/**
 * @jest-environment node
 *
 * The guards on a real Postgres: the flags and settings tables behind
 * `runtime.flags`, `runtime.settings`, `ctx.flags` and `app.config`; the
 * version gate over HTTP; and rate limits on an action and its steps.
 */
import * as z from "zod";

import { appConfig, defineOperation } from "@mrmeg/ops";
import { createOpsClient } from "@mrmeg/ops/client";
import { createHttpHandler } from "@mrmeg/ops/http";
import type { Runtime } from "@mrmeg/ops/server";
import { asCaller, refusalOf } from "@mrmeg/ops/testing";

import type { Tx } from "./app/server/db/adapter";
import { resolveCaller, resolveIdentity } from "./app/server/identity";
import { implement, type AppIdentity } from "./app/server/ops";
import { createAppRuntime } from "./app/server/registry";
import { alice, bob, describeDb, key, openTestDb, type TestDb } from "./app/harness";

describeDb("flags, settings, the version gate and rate limits", () => {
  const flagged = defineOperation({
    name: "probe.flagged",
    title: "Reads flags",
    kind: "read",
    openWorld: false,
    access: "public",
    input: z.object({ names: z.array(z.string()) }),
    output: z.object({ on: z.array(z.string()) }),
  });
  const flaggedWrite = defineOperation({
    name: "probe.flaggedWrite",
    title: "Reads a flag in a write",
    kind: "update",
    openWorld: false,
    access: "user",
    input: z.object({ name: z.string() }),
    output: z.object({ on: z.boolean() }),
  });
  const step = defineOperation({
    name: "probe.step",
    title: "One step",
    kind: "create",
    openWorld: false,
    access: "user",
    rateLimit: { per: "user", limit: 1, windowSeconds: 60 },
    input: z.object({ n: z.number() }),
    output: z.object({ n: z.number() }),
  });
  const bulk = defineOperation({
    name: "probe.bulk",
    title: "Run steps",
    kind: "create",
    action: true,
    openWorld: false,
    access: "user",
    rateLimit: { per: "user", limit: 1, windowSeconds: 60 },
    input: z.object({ steps: z.number().int().min(1).max(5) }),
    output: z.object({ ran: z.number(), flag: z.boolean() }),
  });
  const toggle = defineOperation({
    name: "admin.toggleFlag",
    title: "Turn a flag on",
    kind: "update",
    openWorld: false,
    access: "user",
    input: z.object({ name: z.string() }),
    output: z.object({ mode: z.string() }),
  });

  let db: TestDb;
  let runtime: Runtime<Tx, AppIdentity>;
  let handler: (request: Request) => Promise<Response>;

  beforeAll(async () => {
    db = await openTestDb();
    runtime = createAppRuntime(db.adapter, {
      logger: { info() {}, warn() {}, error() {} },
      extraOperations: [
        implement(flagged, async (input, ctx) => {
          const on: string[] = [];
          for (const name of input.names) if (await ctx.flags.isOn(name)) on.push(name);
          return { on };
        }),
        implement(flaggedWrite, async (input, ctx) => ({ on: await ctx.flags.isOn(input.name) })),
        implement(step, async (input) => ({ n: input.n })),
        implement(bulk, async (input, ctx) => {
          for (let n = 0; n < input.steps; n++) await ctx.run(step, { n });
          return { ran: input.steps, flag: await ctx.flags.isOn("bulkV2") };
        }),
        // An admin operation changes a flag through the runtime, inside its own handler.
        implement(toggle, async (input) => ({ mode: (await runtime.flags.set(input.name, { mode: "on" })).mode })),
      ],
    });
    handler = createHttpHandler(runtime, { resolveIdentity, resolveCaller, clientIp: (request) => request.headers.get("x-client-ip") });
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });
  beforeEach(() => db.reset());

  describe("runtime.flags and runtime.settings", () => {
    test("set creates and replaces a flag; a field left out keeps its stored value; list is sorted", async () => {
      const created = await runtime.flags.set("newCheckout", { mode: "percent", percent: 25 });
      expect(created).toMatchObject({ name: "newCheckout", mode: "percent", percent: 25, userIds: [] });
      expect(Date.parse(created.updatedAt)).not.toBeNaN();
      await runtime.flags.set("beta", { mode: "users", userIds: ["alice", "carol"] });
      // The kill switch: off, then back on at the same percent.
      expect(await runtime.flags.set("newCheckout", { mode: "off" })).toMatchObject({ mode: "off", percent: 25 });
      expect(await runtime.flags.set("newCheckout", { mode: "percent" })).toMatchObject({ mode: "percent", percent: 25 });
      expect((await runtime.flags.list()).map(({ name, mode, percent, userIds }) => ({ name, mode, percent, userIds }))).toEqual([
        { name: "beta", mode: "users", percent: 0, userIds: ["alice", "carol"] },
        { name: "newCheckout", mode: "percent", percent: 25, userIds: [] },
      ]);
    });

    test("set refuses a name, mode or percent it cannot store", async () => {
      await expect(runtime.flags.set("has space", { mode: "on" })).rejects.toThrow('flag name "has space" must be');
      await expect(runtime.flags.set("x", { mode: "maybe" as never })).rejects.toThrow('flag "x" needs a mode');
      await expect(runtime.flags.set("x", { mode: "percent", percent: 150 })).rejects.toThrow("percent must be a whole number from 0 to 100");
      expect(await runtime.flags.list()).toEqual([]);
    });

    test("settings hold any JSON value; an unset key is null", async () => {
      expect(await runtime.settings.get("app.theme")).toBeNull();
      for (const value of [{ accent: "teal", sizes: [1, 2] }, ["a", "b"], 42, "plain", true, null]) {
        await runtime.settings.set("app.theme", value);
        expect(await runtime.settings.get("app.theme")).toEqual(value);
      }
      await runtime.settings.set("minimum_app_version", { ios: "1.4.0" });
      expect(await runtime.settings.get("minimum_app_version")).toEqual({ ios: "1.4.0" });
    });

    test("an admin operation may change flags through the runtime from inside its handler", async () => {
      expect(await asCaller(runtime, alice).data(toggle, { name: "search" })).toEqual({ mode: "on" });
      expect((await runtime.flags.list()).map((flag) => [flag.name, flag.mode])).toEqual([["search", "on"]]);
    });
  });

  describe("ctx.flags", () => {
    test("reads, writes and actions see the flags for their caller", async () => {
      await runtime.flags.set("beta", { mode: "users", userIds: ["alice"] });
      await runtime.flags.set("search", { mode: "on" });
      await runtime.flags.set("bulkV2", { mode: "users", userIds: ["bob"] });
      const names = ["beta", "search", "maintenance"];
      expect(await asCaller(runtime, alice).data(flagged, { names })).toEqual({ on: ["beta", "search"] });
      expect(await asCaller(runtime, bob).data(flagged, { names })).toEqual({ on: ["search"] });
      expect(await asCaller(runtime, null).data(flagged, { names })).toEqual({ on: ["search"] });
      expect(await asCaller(runtime, alice).data(flaggedWrite, { name: "beta" })).toEqual({ on: true });
      expect(await asCaller(runtime, bob).data(bulk, { steps: 1 }, key())).toEqual({ ran: 1, flag: true });
    });

    test("a percent flag gives each user the same answer from every server instance", async () => {
      await runtime.flags.set("rollout", { mode: "percent", percent: 40 });
      const other = createAppRuntime(db.instance().adapter, { logger: { info() {}, warn() {}, error() {} }, extraOperations: [] });
      const users = Array.from({ length: 60 }, (_, i) => ({ subject: `user-${i}` }));
      const here = await Promise.all(users.map(async (user) => (await asCaller(runtime, user).data(appConfig, {})).flags.rollout));
      const there = await Promise.all(users.map(async (user) => (await asCaller(other, user).data(appConfig, {})).flags.rollout));
      expect(there).toEqual(here);
      expect(here.filter(Boolean).length).toBeGreaterThan(10);
      expect(here.filter((on) => !on).length).toBeGreaterThan(10);
    });
  });

  describe("app.config over HTTP", () => {
    test("flags for the signed-in caller, and the version and store link for its platform", async () => {
      await runtime.flags.set("beta", { mode: "users", userIds: ["alice"] });
      await runtime.flags.set("search", { mode: "on" });
      await runtime.settings.set("minimum_app_version", { ios: "1.4.0", android: "1.2.0" });
      await runtime.settings.set("update_url", { ios: "https://apps.apple.com/app/id1", android: "https://play.google.com/store/apps/details?id=x" });
      const read = async (token: string | null, platform?: string) => {
        const headers: Record<string, string> = {};
        if (token) headers.authorization = `Bearer ${token}`;
        if (platform) headers["x-app-platform"] = platform;
        const response = await handler(new Request("http://ops.test/api/ops/app.config", { headers }));
        expect(response.headers.get("cache-control")).toBe(token ? "private, no-store" : "no-store");
        return ((await response.json()) as { data: unknown }).data;
      };
      expect(await read("alice", "ios")).toEqual({ flags: { beta: true, search: true }, minimumVersion: "1.4.0", updateUrl: "https://apps.apple.com/app/id1" });
      expect(await read("bob", "android")).toEqual({
        flags: { beta: false, search: true },
        minimumVersion: "1.2.0",
        updateUrl: "https://play.google.com/store/apps/details?id=x",
      });
      expect(await read(null)).toEqual({ flags: { beta: false, search: true }, minimumVersion: null, updateUrl: null });
    });
  });

  describe("the version gate over HTTP", () => {
    test("an app below its platform's minimum is refused 426 everywhere but app.config, and told once", async () => {
      let notified = 0;
      const client = (version: string) =>
        createOpsClient({
          baseUrl: "http://ops.test",
          getToken: () => "alice",
          appVersion: version,
          platform: "ios",
          fetch: (url, init) => handler(new Request(url, init)),
          onUpdateRequired: () => {
            notified += 1;
          },
        });
      await runtime.settings.set("minimum_app_version", { ios: "1.4.0" });
      await runtime.settings.set("update_url", { ios: "https://apps.apple.com/app/id1" });

      const old = client("1.3.0");
      const refused = await old.safeCall(flagged, { names: [] });
      expect(refused.status === "refused" && [refused.error.code, refused.error.details]).toEqual([
        "update_required",
        { minimumVersion: "1.4.0", updateUrl: "https://apps.apple.com/app/id1" },
      ]);
      await expect(old.pending()).rejects.toMatchObject({ code: "update_required" });
      expect(await old.call(appConfig, {})).toMatchObject({ minimumVersion: "1.4.0", updateUrl: "https://apps.apple.com/app/id1" });
      expect(notified).toBe(1);

      expect(await client("1.4.0").call(flagged, { names: [] })).toEqual({ on: [] });
      // No version header: never gated.
      const unversioned = createOpsClient({ baseUrl: "http://ops.test", getToken: () => "alice", fetch: (url, init) => handler(new Request(url, init)) });
      expect(await unversioned.call(flagged, { names: [] })).toEqual({ on: [] });
    });
  });

  describe("rate limits", () => {
    test("an action is limited; the steps it runs with ctx.run are not", async () => {
      const bulkAs = (subject: string) => asCaller(runtime, { subject });
      expect(await bulkAs("carol").data(bulk, { steps: 3 }, key())).toMatchObject({ ran: 3 });
      expect((await refusalOf(bulkAs("carol").call(bulk, { steps: 1 }, key()))).code).toBe("rate_limited");
      // The same step called directly is limited, once per user.
      expect(await bulkAs("dave").data(step, { n: 1 }, key())).toEqual({ n: 1 });
      expect((await refusalOf(bulkAs("dave").call(step, { n: 2 }, key()))).code).toBe("rate_limited");
    });

    test("a write at its limit, retried with the same key, replays from the journal instead of rate_limited", async () => {
      const erin = asCaller(runtime, { subject: "erin" });
      const k = key("step");
      const first = await erin.call(step, { n: 7 }, k);
      expect(first).toMatchObject({ status: "done", data: { n: 7 }, replayed: false });
      const retried = await erin.call(step, { n: 7 }, k);
      expect(retried).toEqual({ ...first, replayed: true });
      // A different key at the limit is a new call, and is refused.
      expect((await refusalOf(erin.call(step, { n: 7 }, key("step")))).code).toBe("rate_limited");
    });

    test("over HTTP, the client's retry after a lost answer reaches the replay", async () => {
      let dropFirst = true;
      const client = createOpsClient({
        baseUrl: "http://ops.test",
        getToken: () => "frank",
        retryDelayMs: () => 0,
        fetch: async (url, init) => {
          const response = await handler(new Request(url, init));
          if (dropFirst) {
            dropFirst = false;
            throw new TypeError("Network request failed"); // committed, but the answer never arrived
          }
          return response;
        },
      });
      const result = await client.safeCall(step, { n: 1 });
      expect(result).toMatchObject({ status: "done", data: { n: 1 }, replayed: true });
      const again = await client.safeCall(step, { n: 1 });
      expect(again.status === "refused" && again.error.code).toBe("rate_limited");
    });

    test("over HTTP a signed-out caller is limited by the address the app's clientIp returns", async () => {
      const limitedRead = defineOperation({
        name: "probe.limitedRead",
        title: "Limited read",
        kind: "read",
        openWorld: false,
        access: "public",
        cache: { maxAge: 30 },
        rateLimit: { per: "user", limit: 1, windowSeconds: 60 },
        input: z.object({}),
        output: z.object({ ok: z.boolean() }),
      });
      const limited = createAppRuntime(db.adapter, {
        logger: { info() {}, warn() {}, error() {} },
        extraOperations: [implement(limitedRead, async () => ({ ok: true }))],
      });
      const limitedHandler = createHttpHandler(limited, { resolveIdentity, clientIp: (request) => request.headers.get("x-client-ip") });
      const get = (ip: string) => limitedHandler(new Request("http://ops.test/api/ops/probe.limitedRead", { headers: { "x-client-ip": ip } }));
      expect((await get("203.0.113.1")).status).toBe(200);
      const refused = await get("203.0.113.1");
      expect([refused.status, refused.headers.get("retry-after")]).toEqual([429, "60"]);
      expect((await get("203.0.113.2")).status).toBe(200);
    });
  });
});
