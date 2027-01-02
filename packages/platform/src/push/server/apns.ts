import { connect, type ClientHttp2Session } from "node:http2";
import { defineEffect, PermanentEffectError, type Effect, type OpsAdapter } from "@mrmeg/ops/server";
import * as z from "zod";
import { effectQueries } from "./database";
import type { tableNames } from "./install";

export interface ApnsCredentials {
  keyId: string;
  teamId: string;
  keyP8: string;
  bundleId: string;
}

export interface ApnsRequest {
  origin: string;
  path: string;
  headers: Record<string, string>;
  body: string;
}

export type ApnsTransport = (request: ApnsRequest) => Promise<{ status: number; reason?: string }>;

const AUTH_MAX_AGE_MS = 50 * 60_000;
const APNS_ORIGINS = {
  production: "https://api.push.apple.com",
  development: "https://api.sandbox.push.apple.com",
};

export function apnsFromEnv(env: Readonly<Record<string, string | undefined>>): ApnsCredentials | undefined {
  const keyId = env.APNS_KEY_ID?.trim();
  const teamId = env.APNS_TEAM_ID?.trim();
  const keyP8 = env.APNS_KEY_P8?.trim();
  const bundleId = env.APNS_BUNDLE_ID?.trim();
  if (keyId && teamId && keyP8 && bundleId) return { keyId, teamId, keyP8, bundleId };
}

export function createApnsAuthToken(
  { keyId, teamId, keyP8 }: ApnsCredentials,
  now: () => Date = () => new Date(),
): () => Promise<string> {
  let key: Promise<CryptoKey> | undefined;
  let cached: { at: number; value: Promise<string> } | undefined;
  const sign = async (at: number) => {
    try {
      const pem = keyP8.replace(/\\n/g, "\n").replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
      key ??= crypto.subtle.importKey("pkcs8", Buffer.from(pem, "base64"), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
      const header = Buffer.from(JSON.stringify({ alg: "ES256", kid: keyId })).toString("base64url");
      const claims = Buffer.from(JSON.stringify({ iss: teamId, iat: Math.floor(at / 1000) })).toString("base64url");
      const input = `${header}.${claims}`;
      // WebCrypto returns the IEEE P1363 r || s bytes required by JOSE.
      const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await key, Buffer.from(input));
      if (signature.byteLength !== 64) throw new Error("Invalid ES256 signature size");
      return `${input}.${Buffer.from(signature).toString("base64url")}`;
    } catch {
      throw new PermanentEffectError("APNs signing key is invalid");
    }
  };
  return () => {
    const at = now().getTime();
    if (!cached || at - cached.at >= AUTH_MAX_AGE_MS) cached = { at, value: sign(at) };
    return cached.value;
  };
}

export function createApnsHttp2Transport(): ApnsTransport {
  const sessions = new Map<string, ClientHttp2Session>();
  function sessionFor(origin: string): ClientHttp2Session {
    const existing = sessions.get(origin);
    if (existing && !existing.closed && !existing.destroyed) return existing;
    const session = connect(origin);
    sessions.set(origin, session);
    session.on("error", () => session.destroy());
    session.on("goaway", () => session.close());
    session.once("close", () => {
      if (sessions.get(origin) === session) sessions.delete(origin);
    });
    session.setTimeout(60_000, () => session.close());
    session.unref();
    return session;
  }

  return ({ origin, path, headers, body }) => new Promise((resolve, reject) => {
    const stream = sessionFor(origin).request({
      ":method": "POST",
      ":path": path,
      ...headers,
    }, { signal: AbortSignal.timeout(10_000) });
    let status = 0;
    let text = "";
    stream.setEncoding("utf8");
    stream.on("response", (headers) => { status = Number(headers[":status"]); });
    stream.on("data", (part: string) => {
      if (text.length + part.length > 16_384) {
        stream.destroy(new Error("APNs response is too large"));
        return;
      }
      text += part;
    });
    stream.on("error", reject);
    stream.on("close", () => reject(new Error("APNs stream closed")));
    stream.on("end", () => {
      if (!status) {
        reject(new Error("APNs returned no status"));
        return;
      }
      let reason: string | undefined;
      try {
        const parsed = JSON.parse(text) as { reason?: unknown };
        if (typeof parsed?.reason === "string") reason = parsed.reason;
      } catch {
        // Only the response status is needed if there is no structured reason.
      }
      resolve({ status, reason });
    });
    stream.end(body);
  });
}

const appleTarget = z.object({
  to: z.string().min(1).max(256),
  token: z.string().min(32).max(256).regex(/^(?:[0-9a-fA-F]{2})+$/),
  environment: z.enum(["development", "production"]).default("production"),
  collapseId: z.string().max(64).refine((value) => Buffer.byteLength(value) <= 64).optional(),
  expiration: z.number().int().nonnegative().optional(),
  priority: z.union([z.literal(5), z.literal(10)]).optional(),
});
const json = z.record(z.string(), z.json());
const activityUpdate = appleTarget.extend({ contentState: json, staleDate: z.number().int().nonnegative().optional() });
const activityStart = activityUpdate.extend({
  attributesType: z.string().min(1).max(256),
  attributes: json,
  alert: z.object({ title: z.string(), body: z.string() }),
});
const activityEnd = activityUpdate.extend({ dismissalDate: z.number().int().nonnegative().optional() });

type AppleTarget = z.output<typeof appleTarget>;
type LiveActivityFields = {
  contentState: z.output<typeof json>;
  staleDate?: number;
  dismissalDate?: number;
  attributesType?: string;
  attributes?: z.output<typeof json>;
  alert?: { title: string; body: string };
};

export interface AppleOptions {
  credentials?: ApnsCredentials;
  transport?: ApnsTransport;
  now?: () => Date;
}

const permanentReasons = new Set([
  "BadDeviceToken", "Unregistered", "DeviceTokenNotForTopic", "BadTopic", "TopicDisallowed",
  "InvalidProviderToken", "ExpiredProviderToken", "MissingProviderToken", "BadEnvironmentKeyIdInToken", "PayloadTooLarge", "BadPriority",
]);

export function appleEffects<Db>(
  adapter: OpsAdapter<Db>,
  tables: ReturnType<typeof tableNames>,
  { credentials, transport = createApnsHttp2Transport(), now = () => new Date() }: AppleOptions,
) {
  const database = effectQueries(adapter);
  const auth = credentials && createApnsAuthToken(credentials, now);

  async function send(target: AppleTarget, type: "liveactivity" | "widgets", aps: Record<string, unknown>) {
    if (!credentials || !auth) throw new PermanentEffectError("APNs is not configured");
    const token = target.token.toLowerCase();
    const body = JSON.stringify({ aps });
    if (Buffer.byteLength(body) > 4096) throw new PermanentEffectError("APNs payload exceeds 4096 bytes");
    const authorization = `bearer ${await auth()}`;
    const headers = {
      authorization,
      "content-type": "application/json",
      "apns-push-type": type,
      "apns-topic": `${credentials.bundleId}.push-type.${type}`,
      "apns-priority": String(target.priority ?? (type === "widgets" ? 5 : 10)),
      ...(target.collapseId ? { "apns-collapse-id": target.collapseId } : {}),
      ...(target.expiration === undefined ? {} : { "apns-expiration": String(target.expiration) }),
    };
    const post = async (environment: AppleTarget["environment"]) => {
      try {
        return await transport({ origin: APNS_ORIGINS[environment], path: `/3/device/${token}`, headers, body });
      } catch {
        throw new Error("APNs request failed");
      }
    };
    const owned = async () => (await database((query) => query<{ id: string; generation: string; revision: number }>(
      `select id, generation, revision::float8 as revision from ${tables.tokens} where user_id = $1 and token = $2 and provider = $3`,
      [target.to, token, type === "widgets" ? "apns-widget" : "apns-live-activity"],
    )))[0];
    const row = await owned();
    if (!row) return;
    let response = await post(target.environment);
    if (response.reason === "BadDeviceToken") {
      // The phone may have changed hands while the first host answered.
      const current = await owned();
      if (!current) return;
      // Registered again since: neither host has been asked about that one.
      if (current.generation !== row.generation || current.revision !== row.revision) throw new Error("APNs token registered again");
      const other = await post(target.environment === "production" ? "development" : "production");
      // A key limited to one environment cannot ask the other, so the first answer stands.
      if (other.reason !== "BadEnvironmentKeyIdInToken") response = other;
    }
    if (response.status === 200) return;
    // Only the registration the answer is about: one made since is a new one.
    if (response.status === 410 || response.reason === "BadDeviceToken") {
      const { id, generation, revision } = row;
      await database((query) => query(
        `delete from ${tables.tokens} where id = $1::uuid and generation = $2::uuid and revision = $3::bigint`,
        [id, generation, revision],
      ));
    }
    if (response.status === 429 || response.status >= 500) throw new Error(`APNs returned HTTP ${response.status}`);
    const reason = response.reason && permanentReasons.has(response.reason) ? `: ${response.reason}` : "";
    throw new PermanentEffectError(`APNs rejected the request (HTTP ${response.status})${reason}`);
  }

  const live = <I extends z.ZodType<AppleTarget & LiveActivityFields>>(
    event: "start" | "update" | "end",
    input: I,
  ): Effect<I> => defineEffect({
      name: `liveActivity.${event}`,
      input,
      handler: async (value) => send(value, "liveactivity", {
        event,
        timestamp: Math.floor(now().getTime() / 1000),
        "content-state": value.contentState,
        "stale-date": value.staleDate,
        "dismissal-date": value.dismissalDate,
        "attributes-type": value.attributesType,
        attributes: value.attributes,
        alert: value.alert,
      }),
    });

  return {
    liveActivity: {
      start: live("start", activityStart),
      update: live("update", activityUpdate),
      end: live("end", activityEnd),
    },
    widgets: {
      reload: defineEffect({
        name: "widgets.reload",
        input: appleTarget,
        handler: async (target) => send(target, "widgets", { "content-changed": true }),
      }),
    },
  };
}
