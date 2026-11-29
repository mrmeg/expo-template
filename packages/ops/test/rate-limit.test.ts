/**
 * @jest-environment node
 *
 * Rate limits: the in-memory limiter's fixed windows, how the runtime keys a
 * call (user, else client address), that a refused call opens no transaction,
 * and `Retry-After` over HTTP.
 */
import * as z from "zod";

import { defineOperation, type OperationDef } from "../src/index";
import { createHttpHandler } from "../src/http/index";
import { memoryRateLimiter, opsFor, type RateLimiter } from "../src/server/index";
import { DEFAULT_MAX_KEYS } from "../src/server/rate-limit";
import { asCaller, memoryLogger, refusalOf } from "../src/testing/index";
import { fakeTables } from "./fake-tables";

describe("memoryRateLimiter", () => {
  test("allows `limit` calls per fixed window, then says how long until the window resets", async () => {
    let now = 1_000_000;
    const limiter = memoryRateLimiter({ now: () => now });
    expect(await limiter.hit("k", 2, 60)).toEqual({ allowed: true, retryAfterSeconds: 0 });
    now += 10_000;
    expect(await limiter.hit("k", 2, 60)).toEqual({ allowed: true, retryAfterSeconds: 0 });
    now += 500;
    expect(await limiter.hit("k", 2, 60)).toEqual({ allowed: false, retryAfterSeconds: 50 }); // 49.5 s left, rounded up
    now = 1_000_000 + 60_000; // the window started at the first call
    expect(await limiter.hit("k", 2, 60)).toEqual({ allowed: true, retryAfterSeconds: 0 });
  });

  test("counts each key on its own, and each window length on its own", async () => {
    const limiter = memoryRateLimiter({ now: () => 0 });
    expect((await limiter.hit("a", 1, 60)).allowed).toBe(true);
    expect((await limiter.hit("a", 1, 60)).allowed).toBe(false);
    expect((await limiter.hit("b", 1, 60)).allowed).toBe(true);
    expect((await limiter.hit("a", 1, 3600)).allowed).toBe(true);
  });

  test("holds at most maxKeys per window length: the oldest key's count restarts", async () => {
    const limiter = memoryRateLimiter({ now: () => 0, maxKeys: 2 });
    await limiter.hit("a", 1, 60);
    await limiter.hit("b", 1, 60);
    await limiter.hit("c", 1, 60); // evicts a
    expect((await limiter.hit("a", 1, 60)).allowed).toBe(true);
    expect((await limiter.hit("c", 1, 60)).allowed).toBe(false);
  });

  test("never answers less than one second to wait", async () => {
    let now = 0;
    const limiter = memoryRateLimiter({ now: () => now });
    await limiter.hit("k", 1, 1);
    now = 999;
    expect(await limiter.hit("k", 1, 1)).toEqual({ allowed: false, retryAfterSeconds: 1 });
  });
});

describe("rateLimit on a definition", () => {
  const base = { title: "T", kind: "read", openWorld: false, access: "public", input: z.object({}), output: z.object({}) } as const;
  test.each([
    [{ per: "device", limit: 1, windowSeconds: 1 }, 'rateLimit.per must be "user" or "ip"'],
    [{ per: "user", limit: 0, windowSeconds: 1 }, "rateLimit.limit must be a whole number of calls, at least 1"],
    [{ per: "user", limit: 1.5, windowSeconds: 1 }, "rateLimit.limit must be a whole number of calls, at least 1"],
    [{ per: "ip", limit: 1, windowSeconds: 0 }, "rateLimit.windowSeconds must be whole seconds, at least 1"],
  ])("%j is refused at import", (rateLimit, message) => {
    expect(() => defineOperation({ ...base, name: "probe.limited", rateLimit } as unknown as OperationDef)).toThrow(message);
  });

  test("an internal operation cannot be limited: ctx.run never is", () => {
    expect(() =>
      defineOperation({ ...base, kind: "create", name: "probe.inner", internal: true, rateLimit: { per: "user", limit: 1, windowSeconds: 1 } }),
    ).toThrow("an internal operation is only run by an action's ctx.run, which is never rate limited");
  });
});

describe("the runtime's limit", () => {
  const perUser = defineOperation({
    name: "probe.perUser",
    title: "Limited per user",
    kind: "read",
    openWorld: false,
    access: "public",
    rateLimit: { per: "user", limit: 2, windowSeconds: 60 },
    input: z.object({ n: z.number().optional() }),
    output: z.object({ ok: z.boolean() }),
  });
  const perIp = defineOperation({
    name: "probe.perIp",
    title: "Limited per address",
    kind: "update",
    openWorld: false,
    access: "public",
    rateLimit: { per: "ip", limit: 1, windowSeconds: 30 },
    input: z.object({}),
    output: z.object({ ok: z.boolean() }),
  });
  const { implement, createRuntime } = opsFor<null>();
  const operations = [implement(perUser, async () => ({ ok: true })), implement(perIp, async () => ({ ok: true }))];
  const quiet = { info() {}, warn() {}, error() {} };

  function setup(rateLimiter?: RateLimiter) {
    const tables = fakeTables();
    let now = Date.parse("2026-11-29T12:00:00Z");
    const runtime = createRuntime({ adapter: tables.adapter, operations, logger: quiet, now: () => new Date(now), ...(rateLimiter ? { rateLimiter } : {}) });
    return { runtime, tables, tick: (ms: number) => (now += ms) };
  }

  test("per user: each signed-in user has their own count; the refusal carries the seconds to wait", async () => {
    const { runtime, tick } = setup();
    const alice = { identity: { subject: "alice" } };
    await runtime.call(perUser, {}, alice);
    await runtime.call(perUser, {}, alice);
    const refused = await refusalOf(runtime.call(perUser, {}, alice));
    expect([refused.code, refused.details]).toEqual(["rate_limited", { retryAfterSeconds: 60 }]);
    expect((await runtime.call(perUser, {}, { identity: { subject: "bob" } })).status).toBe("done");
    tick(60_000); // on the runtime's clock
    expect((await runtime.call(perUser, {}, alice)).status).toBe("done");
  });

  test("per user, signed out: counted by client address, and not at all without one", async () => {
    const { runtime } = setup();
    await runtime.call(perUser, {}, { identity: null, clientIp: "203.0.113.7" });
    await runtime.call(perUser, {}, { identity: null, clientIp: "203.0.113.7" });
    expect((await refusalOf(runtime.call(perUser, {}, { identity: null, clientIp: "203.0.113.7" }))).code).toBe("rate_limited");
    expect((await runtime.call(perUser, {}, { identity: null, clientIp: "203.0.113.8" })).status).toBe("done");
    for (let i = 0; i < 5; i++) expect((await runtime.call(perUser, {}, { identity: null })).status).toBe("done");
  });

  test("per ip: one count per address whoever is signed in", async () => {
    const { runtime } = setup();
    await runtime.call(perIp, {}, { identity: { subject: "alice" }, clientIp: "198.51.100.1" });
    expect((await refusalOf(runtime.call(perIp, {}, { identity: { subject: "bob" }, clientIp: "198.51.100.1" }))).code).toBe("rate_limited");
    expect((await runtime.call(perIp, {}, { identity: { subject: "bob" }, clientIp: "198.51.100.2" })).status).toBe("done");
  });

  test("a refused call opens no transaction, and invalid input still counts", async () => {
    const { runtime, tables } = setup();
    const alice = { identity: { subject: "alice" } };
    expect((await refusalOf(runtime.call(perUser, { n: "x" as unknown as number }, alice))).code).toBe("invalid_input");
    await runtime.call(perUser, {}, alice);
    const opened = tables.transactions.length;
    expect((await refusalOf(runtime.call(perUser, {}, alice))).code).toBe("rate_limited");
    expect(tables.transactions.length).toBe(opened);
  });

  test("asks the limiter given to createRuntime, with the operation in the key", async () => {
    const hits: [string, number, number][] = [];
    const { runtime } = setup({
      hit: async (key, limit, windowSeconds) => {
        hits.push([key, limit, windowSeconds]);
        return { allowed: false, retryAfterSeconds: 2.2 };
      },
    });
    const refused = await refusalOf(asCaller(runtime, { subject: "alice" }).call(perUser, {}));
    expect(refused.details).toEqual({ retryAfterSeconds: 3 });
    expect(hits).toEqual([["probe.perUser|user:alice", 2, 60]]);
  });

  test("a failing limiter lets the call through and logs why", async () => {
    const logger = memoryLogger();
    const tables = fakeTables();
    const runtime = createRuntime({
      adapter: tables.adapter,
      operations,
      logger,
      rateLimiter: { hit: async () => Promise.reject(new Error("limiter store is down")) },
    });
    expect((await runtime.call(perUser, {}, { identity: { subject: "alice" } })).status).toBe("done");
    expect(logger.entries.map((entry) => [entry.level, entry.message, entry.fields.message])).toEqual([
      ["error", "rate limiter failed; the call was let through", "limiter store is down"],
    ]);
  });

  test("an operation without rateLimit is never counted", async () => {
    const hits: string[] = [];
    const free = defineOperation({ name: "probe.free", title: "Free", kind: "read", openWorld: false, access: "public", input: z.object({}), output: z.object({}) });
    const runtime = createRuntime({
      adapter: fakeTables().adapter,
      operations: [implement(free, async () => ({}))],
      logger: quiet,
      rateLimiter: { hit: async (key) => (hits.push(key), { allowed: false, retryAfterSeconds: 1 }) },
    });
    await runtime.call(free, {}, { identity: null, clientIp: "203.0.113.7" });
    expect(hits).toEqual([]);
  });

  describe("a retry is not a new call", () => {
    const send = defineOperation({
      name: "probe.send",
      title: "Send",
      kind: "create",
      openWorld: false,
      access: "user",
      rateLimit: { per: "user", limit: 1, windowSeconds: 60 },
      input: z.object({ to: z.string(), fail: z.boolean().optional() }),
      output: z.object({ sent: z.boolean() }),
      errors: { unreachable_address: "That address does not answer. Check it and try again." },
    });
    const handlers = [
      implement(send, async (input, ctx) => {
        if (input.fail) throw ctx.refuse("unreachable_address");
        return { sent: true };
      }),
    ];

    function sending(limit?: RateLimiter) {
      let now = Date.parse("2026-11-29T12:00:00Z");
      const runtime = createRuntime({ adapter: fakeTables().adapter, operations: handlers, logger: quiet, now: () => new Date(now), ...(limit ? { rateLimiter: limit } : {}) });
      const alice = asCaller(runtime, { subject: "alice" });
      return { runtime, alice, tick: (ms: number) => (now += ms) };
    }

    test("the same key and input again is neither counted nor refused; another key or other input is", async () => {
      const { runtime, alice } = sending();
      expect((await alice.call(send, { to: "a" }, "key-1")).status).toBe("done");
      expect((await alice.call(send, { to: "a" }, "key-1")).status).toBe("done");
      expect((await alice.call(send, { to: "a" }, "key-1")).status).toBe("done");
      expect((await refusalOf(alice.call(send, { to: "a" }, "key-2"))).code).toBe("rate_limited");
      expect((await refusalOf(alice.call(send, { to: "b" }, "key-1"))).code).toBe("rate_limited");
      // Per caller: bob's call with alice's key is his own, and his first.
      const bob = asCaller(runtime, { subject: "bob" });
      expect((await bob.call(send, { to: "a" }, "key-1")).status).toBe("done");
      expect((await refusalOf(bob.call(send, { to: "a" }, "key-2"))).code).toBe("rate_limited");
    });

    test("a call that failed is forgotten: the same key again is a new attempt and counts", async () => {
      const { alice } = sending();
      expect((await refusalOf(alice.call(send, { to: "a", fail: true }, "key-1"))).code).toBe("unreachable_address");
      expect((await refusalOf(alice.call(send, { to: "a", fail: true }, "key-1"))).code).toBe("rate_limited");
    });

    test("the memory expires with the window", async () => {
      const { alice, tick } = sending();
      expect((await alice.call(send, { to: "a" }, "key-1")).status).toBe("done");
      tick(60_000);
      // The window is over: the repeat is counted in the new one, so another key is refused.
      expect((await alice.call(send, { to: "a" }, "key-1")).status).toBe("done");
      expect((await refusalOf(alice.call(send, { to: "a" }, "key-2"))).code).toBe("rate_limited");
    });

    test("the memory is bounded like the limiter's keys: past the cap the oldest call is counted again", async () => {
      const hits: string[] = [];
      const { alice } = sending({ hit: async (key) => (hits.push(key), { allowed: true, retryAfterSeconds: 0 }) });
      for (let i = 0; i <= DEFAULT_MAX_KEYS; i++) await alice.call(send, { to: "a" }, `key-${i}`);
      expect(hits.length).toBe(DEFAULT_MAX_KEYS + 1);
      await alice.call(send, { to: "a" }, `key-${DEFAULT_MAX_KEYS}`); // still remembered: not counted
      expect(hits.length).toBe(DEFAULT_MAX_KEYS + 1);
      await alice.call(send, { to: "a" }, "key-0"); // evicted: counted again
      expect(hits.length).toBe(DEFAULT_MAX_KEYS + 2);
    }, 60_000);

    test("a call with no key is counted every time", async () => {
      const { runtime } = setup();
      await runtime.call(perIp, {}, { identity: null, clientIp: "198.51.100.9" });
      expect((await refusalOf(runtime.call(perIp, {}, { identity: null, clientIp: "198.51.100.9" }))).code).toBe("rate_limited");
    });
  });

  describe("over HTTP", () => {
    test("a refusal is 429 with Retry-After from the limiter, keyed by the app's clientIp", async () => {
      const { runtime } = setup();
      const handler = createHttpHandler(runtime, {
        resolveIdentity: async () => null,
        clientIp: (request) => request.headers.get("x-forwarded-for")?.split(",")[0] ?? null,
      });
      const send = (ip: string) =>
        handler(new Request("http://x/api/ops/probe.perIp", { method: "POST", headers: { "x-forwarded-for": ip }, body: "{}" }));
      expect((await send("192.0.2.1, 10.0.0.1")).status).toBe(200);
      const refused = await send("192.0.2.1");
      expect(refused.status).toBe(429);
      expect(refused.headers.get("retry-after")).toBe("30");
      expect(await refused.json()).toEqual({
        error: { code: "rate_limited", message: "Too many requests. Wait a minute, then try again.", details: { retryAfterSeconds: 30 } },
      });
      expect((await send("192.0.2.2")).status).toBe(200);
    });

    test("without clientIp, a per-ip limit counts nothing, and the handler says so once", async () => {
      const logger = memoryLogger();
      const runtime = createRuntime({ adapter: fakeTables().adapter, operations, logger });
      const handler = createHttpHandler(runtime, { resolveIdentity: async () => null });
      for (let i = 0; i < 3; i++) {
        expect((await handler(new Request("http://x/api/ops/probe.perIp", { method: "POST", body: "{}" }))).status).toBe(200);
      }
      expect(logger.entries.map((entry) => [entry.level, entry.message, entry.fields.operations])).toEqual([
        ["warn", "createHttpHandler has no clientIp, so these operations' per-ip rate limits count nothing", ["probe.perIp"]],
      ]);
    });
  });
});
