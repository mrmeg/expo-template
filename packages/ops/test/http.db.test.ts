/**
 * @jest-environment node
 */
import * as z from "zod";

import { defineOperation, isAwaitingConfirmation, OpError } from "@mrmeg/ops";
import { createOpsClient } from "@mrmeg/ops/client";
import { createHttpHandler } from "@mrmeg/ops/http";
import type { Runtime } from "@mrmeg/ops/server";

import { cancelEvent, createEvent, getEvent, listEvents, updateEvent } from "./app/core/events/definitions";
import type { Tx } from "./app/server/db/adapter";
import { resolveCaller, resolveIdentity } from "./app/server/identity";
import { implement, type AppIdentity } from "./app/server/ops";
import { createAppRuntime } from "./app/server/registry";
import { describeDb, inAnHour, key, openTestDb, type TestDb } from "./app/harness";

describeDb("HTTP transport", () => {
  const busyOp = defineOperation({ name: "probe.busy", title: "Always busy", kind: "update", openWorld: false, access: "public", input: z.object({}), output: z.object({}) });
  const crashOp = defineOperation({ name: "probe.crash", title: "Crashes", kind: "update", openWorld: false, access: "public", input: z.object({}), output: z.object({}) });
  const limitedOp = defineOperation({ name: "probe.limited", title: "Rate limited", kind: "update", openWorld: false, access: "public", input: z.object({}), output: z.object({}) });

  let db: TestDb;
  let runtime: Runtime<Tx, AppIdentity>;
  let handler: (request: Request) => Promise<Response>;
  const BASE = "http://ops.test/api/ops";

  beforeAll(async () => {
    db = await openTestDb();
    runtime = createAppRuntime(db.adapter, {
      logger: { info() {}, warn() {}, error() {} },
      retry: { maxAttempts: 2, sleep: async () => {} },
      extraOperations: [
        implement(busyOp, async () => {
          throw Object.assign(new Error("serialization failure"), { code: "40001" });
        }),
        implement(crashOp, async () => {
          throw new Error("secret stack detail");
        }),
        implement(limitedOp, async (_input, ctx) => {
          throw ctx.refuse("rate_limited");
        }),
      ],
    });
    handler = createHttpHandler(runtime, { resolveIdentity, resolveCaller });
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });
  beforeEach(() => db.reset());

  function get(name: string, input?: unknown, token?: string) {
    const query = input === undefined ? "" : `?input=${encodeURIComponent(JSON.stringify(input))}`;
    return handler(new Request(`${BASE}/${name}${query}`, { headers: token ? { authorization: `Bearer ${token}` } : {} }));
  }

  function post(name: string, body: unknown, options: { token?: string; key?: string } = {}) {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    if (options.key) headers["Idempotency-Key"] = options.key;
    return handler(new Request(`${BASE}/${name}`, { method: "POST", headers, body: JSON.stringify(body) }));
  }

  const eventInput = () => ({ title: "Picnic", startsAt: inAnHour(), capacity: 10, priceCents: 1500 });

  async function created(token = "alice") {
    const response = await post("events.create", eventInput(), { token, key: key() });
    return ((await response.json()) as { data: { id: string } }).data;
  }

  describe("reads over GET", () => {
    test("a public read with a lifetime is shared-cacheable, and ignores the token", async () => {
      await created();
      const anonymous = await get("events.list", { limit: 5 });
      expect(anonymous.status).toBe(200);
      expect(anonymous.headers.get("cache-control")).toBe("public, max-age=60, stale-while-revalidate=300");
      const body = (await anonymous.json()) as { data: { events: unknown[] }; journalId: null };
      expect(body.data.events).toHaveLength(1);
      expect(body.journalId).toBeNull();
      const signedIn = await get("events.list", { limit: 5 }, "alice");
      expect(signedIn.headers.get("cache-control")).toBe("public, max-age=60, stale-while-revalidate=300");
    });

    test("an authenticated read is never shared-cacheable", async () => {
      const event = await created();
      const response = await get("events.get", { id: event.id }, "alice");
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("a read over POST, and a write over GET, are refused", async () => {
      expect((await post("events.get", {}, { token: "alice" })).status).toBe(400);
      expect((await get("events.create", {}, "alice")).status).toBe(400);
    });

    test("the input query parameter must be JSON", async () => {
      const response = await handler(new Request(`${BASE}/events.list?input=%7Bnope`));
      expect(response.status).toBe(400);
      expect(((await response.json()) as { error: { code: string } }).error.code).toBe("invalid_input");
    });
  });

  describe("refusals map to statuses", () => {
    async function errorOf(response: Response) {
      return { status: response.status, cache: response.headers.get("cache-control"), ...((await response.json()) as { error: { code: string; message: string; details?: unknown } }).error };
    }

    test("declared refusal: 422 with the definition's sentence", async () => {
      expect(await errorOf(await get("events.get", { id: crypto.randomUUID() }, "alice"))).toEqual({
        status: 422,
        cache: "no-store",
        code: "event_not_found",
        message: "That event no longer exists. Refresh the list.",
      });
    });

    test("unauthenticated 401, forbidden 403, invalid_input 400 with issues", async () => {
      expect((await errorOf(await get("events.get", { id: crypto.randomUUID() }))).status).toBe(401);
      const event = await created("alice");
      const forbidden = await errorOf(await post("events.update", { id: event.id, title: "Mine now" }, { token: "bob" }));
      expect(forbidden).toMatchObject({ status: 403, code: "forbidden" });
      const invalid = await errorOf(await post("events.create", { title: "" }, { token: "alice", key: key() }));
      expect(invalid).toMatchObject({ status: 400, code: "invalid_input" });
      expect((invalid.details as { issues: unknown[] }).issues.length).toBeGreaterThan(0);
    });

    test("not_found 404 for an unknown or internal operation", async () => {
      expect((await errorOf(await post("events.nope", {}, { token: "alice" }))).status).toBe(404);
      expect((await errorOf(await post("events.recordPayment", {}, { token: "alice", key: key() }))).status).toBe(404);
    });

    test("conflict 409 for a key reused with different input", async () => {
      const k = key();
      await post("events.create", eventInput(), { token: "alice", key: k });
      expect(await errorOf(await post("events.create", { ...eventInput(), title: "Other" }, { token: "alice", key: k }))).toMatchObject({
        status: 409,
        code: "conflict",
      });
    });

    test("rate_limited 429 and busy 503, both with Retry-After", async () => {
      const limited = await post("probe.limited", {});
      expect(limited.status).toBe(429);
      expect(limited.headers.get("retry-after")).toBe("1");
      const busy = await post("probe.busy", {});
      expect(busy.status).toBe(503);
      expect(busy.headers.get("retry-after")).toBe("1");
      expect((await errorOf(busy)).code).toBe("busy");
    });

    test("internal 500 carries only a reference", async () => {
      const error = await errorOf(await post("probe.crash", {}));
      expect(error).toMatchObject({ status: 500, code: "internal" });
      expect(Object.keys(error.details as object)).toEqual(["reference"]);
      expect(JSON.stringify(error)).not.toContain("secret stack detail");
    });
  });

  describe("writes over POST", () => {
    test("a create repeated with its Idempotency-Key replays", async () => {
      const k = key();
      const input = eventInput();
      const first = await post("events.create", input, { token: "alice", key: k });
      const second = await post("events.create", input, { token: "alice", key: k });
      expect(first.status).toBe(200);
      expect(second.headers.get("idempotent-replayed")).toBe("true");
      expect(await second.json()).toEqual(await first.json());
    });

    test("awaiting confirmation is 202; the app approves over POST /_approve", async () => {
      const event = await created("alice");
      const asked = await post("events.cancel", { id: event.id }, { token: "assistant:alice", key: key() });
      expect(asked.status).toBe(202);
      const body = (await asked.json()) as { status: string; journalId: string };
      expect(body.status).toBe("awaiting_confirmation");
      const pending = await get("_pending", undefined, "alice");
      expect(((await pending.json()) as { data: { journalId: string }[] }).data.map((p) => p.journalId)).toEqual([body.journalId]);
      expect((await post("_approve", { journalId: body.journalId }, { token: "assistant:alice" })).status).toBe(403);
      const approved = await post("_approve", { journalId: body.journalId }, { token: "alice" });
      expect(approved.status).toBe(200);
      expect(((await approved.json()) as { data: { status: string } }).data.status).toBe("cancelled");
    });
  });

  describe("the client over the handler", () => {
    const requests: Request[] = [];
    const client = (token: string | null) =>
      createOpsClient({
        baseUrl: "http://ops.test",
        getToken: () => token,
        appVersion: "1.2.3",
        platform: "ios",
        validateOutput: true,
        fetch: async (url, init) => {
          const request = new Request(url, init);
          requests.push(request.clone());
          return handler(request);
        },
      });

    test("create, read, update and undo end to end", async () => {
      const alice = client("alice");
      const event = await alice.call(createEvent, eventInput());
      expect(event.title).toBe("Picnic");
      expect(requests.at(-1)?.headers.get("x-app-version")).toBe("1.2.3");
      expect(requests.at(-1)?.headers.get("x-app-platform")).toBe("ios");
      expect(requests.at(-1)?.headers.get("idempotency-key")).toBeTruthy();

      expect((await alice.call(getEvent, { id: event.id })).id).toBe(event.id);
      const listed = await alice.call(listEvents, { limit: 3 });
      expect(listed.events.map((e) => e.id)).toEqual([event.id]);
      expect(requests.at(-1)?.headers.get("authorization")).toBeNull(); // a cacheable public read carries no token

      const updated = await alice.safeCall(updateEvent, { id: event.id, title: "Barbecue" });
      if (updated.status !== "done") throw new Error(`expected done, got ${updated.status}`);
      const undone = await alice.undo(updated.journalId!);
      expect((undone.data as { title: string }).title).toBe("Picnic");
    });

    test("a refusal arrives as a typed OpError", async () => {
      const result = await client("alice").safeCall(getEvent, { id: crypto.randomUUID() });
      expect(result.status).toBe("refused");
      if (result.status === "refused") {
        expect(result.error).toBeInstanceOf(OpError);
        expect(result.error.code).toBe("event_not_found");
      }
    });

    test("a call from outside the app resolves to awaiting confirmation", async () => {
      const event = await client("alice").call(createEvent, eventInput());
      const asked = await client("assistant:alice").call(cancelEvent, { id: event.id });
      expect(isAwaitingConfirmation(asked)).toBe(true);
      if (!isAwaitingConfirmation(asked)) return;
      const pending = await client("alice").pending();
      expect(pending.map((p) => p.operation)).toEqual(["events.cancel"]);
      const approved = await client("alice").approve(cancelEvent, asked.journalId);
      expect(approved.status).toBe("cancelled");
    });
  });
});
