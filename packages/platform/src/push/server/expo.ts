import { PermanentEffectError } from "@mrmeg/ops/server";
import * as z from "zod";

/** Well inside the outbox lease (60 seconds by default), after which another worker sends again. */
const REQUEST_TIMEOUT_MS = 10_000;
const EXPO_URL = "https://exp.host/--/api/v2/push";
// `details` is for reading only: a shape Expo adds later must not cost the other tickets.
const errorEntry = z.object({
  details: z.object({ error: z.string().optional().catch(undefined) }).optional().catch(undefined),
});
export const expoTicketId = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const ticket = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok"), id: expoTicketId }),
  errorEntry.extend({ status: z.literal("error") }),
]);
const receipt = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok") }),
  errorEntry.extend({ status: z.literal("error") }),
]);

const mixedProjects = z.object({
  errors: z.array(z.object({
    code: z.literal("PUSH_TOO_MANY_EXPERIENCE_IDS"),
    details: z.record(z.string(), z.array(z.string())),
  })).min(1),
});

/** Expo sent nothing, because the tokens belong to more than one Expo project. */
export class MixedExpoProjectsError extends PermanentEffectError {
  constructor(readonly tokensByProject: readonly (readonly string[])[]) {
    super("Expo send rejected tokens from more than one project");
  }
}

async function mixedProjectsIn(res: Response): Promise<MixedExpoProjectsError | undefined> {
  const parsed = mixedProjects.safeParse(await res.json().catch(() => null));
  if (parsed.success) return new MixedExpoProjectsError(Object.values(parsed.data.errors[0]!.details));
}

export function expoTransport(fetcher: typeof fetch, accessToken?: string) {
  /** Ends by itself, also when `fetch` or the body ignores its signal. */
  async function post(path: string, payload: unknown): Promise<unknown> {
    const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`Expo ${path} request failed`)), REQUEST_TIMEOUT_MS);
    });
    try {
      return await Promise.race([request(path, payload, signal), deadline]);
    } finally {
      clearTimeout(timer);
    }
  }
  async function request(path: string, payload: unknown, signal: AbortSignal): Promise<unknown> {
    let res: Response;
    try {
      res = await fetcher(`${EXPO_URL}/${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify(payload),
        signal,
        redirect: "error",
      });
    } catch {
      throw new Error(`Expo ${path} request failed`);
    }
    if (res.status === 400 && path === "send") {
      const mixed = await mixedProjectsIn(res);
      if (mixed) throw mixed;
    } else if (!res.ok) void res.body?.cancel().catch(() => {});
    if (res.status === 429 || res.status >= 500) throw new Error(`Expo ${path} returned HTTP ${res.status}`);
    if (!res.ok) throw new PermanentEffectError(`Expo ${path} rejected the request (HTTP ${res.status})`);
    try {
      return await res.json();
    } catch {
      if (path === "send") throw new PermanentEffectError("Expo accepted the request but returned unreadable tickets");
      throw new Error("Expo returned unreadable receipts");
    }
  }
  return {
    async send(messages: readonly unknown[]) {
      const parsed = z.object({ data: z.union([z.array(ticket), ticket]) }).safeParse(await post("send", messages));
      const tickets = parsed.success ? (Array.isArray(parsed.data.data) ? parsed.data.data : [parsed.data.data]) : [];
      if (tickets.length !== messages.length) throw new PermanentEffectError("Expo accepted the request but ticket count did not match");
      return tickets;
    },
    async receipts(ids: readonly string[]) {
      const parsed = z.object({ data: z.record(z.string(), receipt) }).safeParse(await post("getReceipts", { ids }));
      if (!parsed.success) throw new Error("Expo returned invalid receipts");
      return parsed.data.data;
    },
  };
}
