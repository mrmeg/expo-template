/**
 * `@mrmeg/ops/http`: serve a runtime at `/api/ops/<name>` as a web-standard
 * `(Request) => Promise<Response>`, mountable in an Expo Router API route
 * (`export const GET = handler, POST = handler`), Bun.serve, or anything that
 * speaks Request/Response. Web-standard APIs only.
 *
 * - A read is `GET ?input=<json>`; every other kind is `POST` with a JSON body
 *   and an `Idempotency-Key` header.
 * - A public read with a cache lifetime is served without resolving identity
 *   (the handler sees `identity: null`), so its response is the same for
 *   everyone and marked `public`. Anything else is `no-store`, and `private`
 *   once a caller is signed in.
 * - 200 `{ data, journalId }`; 202 `{ status: "awaiting_confirmation", journalId, message }`;
 *   a refusal is its status with `{ error: { code, message, details? } }`.
 */
import { refusalMessage, type AnyOperation } from "../operation";
import { OpError, isOpError, statusForCode } from "../errors";
import type { CallOptions, Caller, OpsIdentity, Outcome, Runtime } from "../server/runtime";
import { DEFAULT_BASE_PATH, HEADERS, ROUTES } from "../wire";

export interface HttpHandlerOptions<Id> {
  /** Verify the caller's token. Runs before any transaction opens; null for anonymous. */
  resolveIdentity(request: Request): Promise<Id | null>;
  /** Which surface the request comes from. Default: the app. Derive it from the credential, never from a header the caller sets. */
  resolveCaller?(request: Request, identity: Id | null): Caller | Promise<Caller>;
  /** Default `/api/ops`. */
  basePath?: string;
}

const NO_STORE = "no-store";

function respond(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": NO_STORE, ...headers },
  });
}

function refusal(error: OpError, definition?: AnyOperation): Response {
  const message = error.message || refusalMessage(definition, error.code);
  const body = { error: error.details === undefined ? { code: error.code, message } : { code: error.code, message, details: error.details } };
  const headers: Record<string, string> = {};
  if (error.code === "busy" || error.code === "rate_limited") headers["retry-after"] = "1";
  return respond(statusForCode(error.code), body, headers);
}

function outcomeResponse(outcome: Outcome, cacheControl: string): Response {
  if (outcome.status === "awaiting_confirmation") {
    return respond(202, { status: "awaiting_confirmation", journalId: outcome.journalId, message: outcome.message });
  }
  const headers: Record<string, string> = { "cache-control": cacheControl };
  if (outcome.replayed) headers[HEADERS.replayed] = "true";
  return respond(200, { data: outcome.data, journalId: outcome.journalId }, headers);
}

function readCacheControl(definition: AnyOperation, signedIn: boolean): string {
  if (definition.access === "public" && definition.cache) {
    const { maxAge, staleWhileRevalidate } = definition.cache;
    return `public, max-age=${maxAge}${staleWhileRevalidate ? `, stale-while-revalidate=${staleWhileRevalidate}` : ""}`;
  }
  return signedIn ? "private, no-store" : NO_STORE;
}

async function jsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new OpError("invalid_input", { reason: "body_not_json" }, "The request body is not valid JSON.");
  }
}

function headerKey(request: Request): string | null {
  return request.headers.get(HEADERS.idempotencyKey);
}

export function createHttpHandler<Db, Id extends OpsIdentity>(
  runtime: Runtime<Db, Id>,
  options: HttpHandlerOptions<Id>,
): (request: Request) => Promise<Response> {
  const basePath = (options.basePath ?? DEFAULT_BASE_PATH).replace(/\/+$/, "");

  async function who(request: Request): Promise<{ identity: Id | null; caller: Caller }> {
    const identity = await options.resolveIdentity(request);
    const resolved = options.resolveCaller ? await options.resolveCaller(request, identity) : { surface: "app" as const };
    const appVersion = request.headers.get(HEADERS.appVersion) ?? undefined;
    const platform = request.headers.get(HEADERS.platform) ?? undefined;
    return { identity, caller: { ...resolved, ...(appVersion ? { appVersion } : {}), ...(platform ? { platform } : {}) } };
  }

  async function journalStep(request: Request, step: "undo" | "approve" | "decline"): Promise<Response> {
    if (request.method !== "POST") return refusal(new OpError("invalid_input", { reason: "method" }, "Use POST."));
    const body = (await jsonBody(request)) as { journalId?: unknown };
    if (typeof body?.journalId !== "string") {
      throw new OpError("invalid_input", { field: "journalId" }, "Send the journalId of the call.");
    }
    const call: CallOptions<Id> = await who(request);
    if (step === "decline") {
      await runtime.decline(body.journalId, call);
      return respond(200, { data: null, journalId: body.journalId });
    }
    const outcome = step === "undo" ? await runtime.undo(body.journalId, call) : await runtime.approve(body.journalId, call);
    return outcomeResponse(outcome, NO_STORE);
  }

  return async function handle(request: Request): Promise<Response> {
    let definition: AnyOperation | undefined;
    try {
      const path = new URL(request.url).pathname;
      if (!path.startsWith(`${basePath}/`)) throw new OpError("not_found");
      const name = decodeURIComponent(path.slice(basePath.length + 1));

      if (name === ROUTES.undo) return await journalStep(request, "undo");
      if (name === ROUTES.approve) return await journalStep(request, "approve");
      if (name === ROUTES.decline) return await journalStep(request, "decline");
      if (name === ROUTES.pending) {
        const { identity, caller } = await who(request);
        return respond(200, { data: await runtime.pending({ identity, caller }), journalId: null }, { "cache-control": "private, no-store" });
      }

      definition = runtime.get(name);
      if (!definition || definition.internal) throw new OpError("not_found", { operation: name }, "There is no such operation. Update the app.");

      if (definition.kind === "read") {
        if (request.method !== "GET") throw new OpError("invalid_input", { reason: "method" }, `Use GET for ${name}.`);
        const raw = new URL(request.url).searchParams.get("input");
        let input: unknown = {};
        if (raw !== null && raw !== "") {
          try {
            input = JSON.parse(raw);
          } catch {
            throw new OpError("invalid_input", { reason: "input_not_json" }, "The input query parameter is not valid JSON.");
          }
        }
        const sharedCache = definition.access === "public" && definition.cache !== undefined;
        const { identity, caller } = sharedCache ? { identity: null, caller: { surface: "app" as const } } : await who(request);
        const outcome = await runtime.callByName(name, input, { identity, caller });
        return outcomeResponse(outcome, readCacheControl(definition, identity !== null));
      }

      if (request.method !== "POST") throw new OpError("invalid_input", { reason: "method" }, `Use POST for ${name}.`);
      const input = await jsonBody(request);
      const { identity, caller } = await who(request);
      const outcome = await runtime.callByName(name, input, { identity, caller, idempotencyKey: headerKey(request) });
      return outcomeResponse(outcome, NO_STORE);
    } catch (error) {
      if (isOpError(error)) return refusal(error, definition);
      // The runtime already turns handler failures into refusals; this is a transport bug or a failed identity lookup.
      const reference = crypto.randomUUID();
      runtime["~internals"].logger.error("http handler failed", {
        reference,
        error: error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : String(error),
      });
      return refusal(new OpError("internal", { reference }));
    }
  };
}
