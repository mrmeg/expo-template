import { PermanentEffectError } from "@mrmeg/ops/server";
import * as z from "zod";

const EXPO_URL = "https://exp.host/--/api/v2/push";
const errorEntry = z.object({ details: z.object({ error: z.string() }).optional() });
export const expoTicketId = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const ticket = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok"), id: expoTicketId }),
  errorEntry.extend({ status: z.literal("error") }),
]);
const receipt = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok") }),
  errorEntry.extend({ status: z.literal("error") }),
]);

export function expoTransport(fetcher: typeof fetch, accessToken?: string) {
  async function post(path: string, payload: unknown): Promise<unknown> {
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
        signal: AbortSignal.timeout(10_000),
        redirect: "error",
      });
    } catch {
      throw new Error(`Expo ${path} request failed`);
    }
    if (!res.ok) void res.body?.cancel().catch(() => {});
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
