/**
 * @jest-environment node
 *
 * The minimum-version gate: comparing dotted versions, the HTTP adapter's
 * `update_required` (426) on every route but `app.config`, and the client's
 * `onUpdateRequired`, called once.
 */
import * as z from "zod";

import { BUILTIN_REFUSALS, OpError, appConfig, defineOperation } from "../src/index";
import { createOpsClient } from "../src/client/index";
import { createHttpHandler } from "../src/http/index";
import { SETTING_CACHE_MS, opsFor } from "../src/server/index";
import { compareVersions, parseVersion } from "../src/server/settings";
import { memoryLogger } from "../src/testing/index";
import { fakeTables } from "./fake-tables";

describe("versions", () => {
  test("parse the leading dotted numbers", () => {
    expect(parseVersion("1.4.0")).toEqual([1, 4, 0]);
    expect(parseVersion(" 2.10 ")).toEqual([2, 10]);
    expect(parseVersion("v3.0.1")).toEqual([3, 0, 1]);
    expect(parseVersion("1.4.0-beta.2")).toEqual([1, 4, 0]);
    expect(parseVersion("1.4.0 (52)")).toEqual([1, 4, 0]);
    expect(parseVersion("beta")).toBeNull();
    expect(parseVersion("")).toBeNull();
    expect(parseVersion(null)).toBeNull();
  });

  test.each([
    ["1.4.0", "1.4.0", 0],
    ["1.4", "1.4.0", 0],
    ["1.3.9", "1.4.0", -1],
    ["1.10.0", "1.9.0", 1],
    ["2", "1.99.99", 1],
    ["1.4.0.1", "1.4", 1],
    ["0.0.35", "0.0.36", -1],
  ])("%s against %s", (a, b, sign) => {
    expect(Math.sign(compareVersions(parseVersion(a)!, parseVersion(b)!))).toBe(sign);
  });
});

describe("the gate", () => {
  const listThings = defineOperation({
    name: "things.list",
    title: "List things",
    kind: "read",
    openWorld: false,
    access: "public",
    input: z.object({}),
    output: z.object({ things: z.array(z.string()) }),
  });
  const { implement, createRuntime } = opsFor<null>();

  function setup(settings: Record<string, unknown> = {}) {
    const tables = fakeTables({
      settings: {
        minimum_app_version: { ios: "1.4.0", android: "1.2.0" },
        update_url: { ios: "https://apps.apple.com/app/id1" },
        ...settings,
      },
    });
    let now = Date.parse("2026-11-29T12:00:00Z");
    const logger = memoryLogger();
    const runtime = createRuntime({
      adapter: tables.adapter,
      operations: [implement(listThings, async () => ({ things: ["a"] }))],
      logger,
      now: () => new Date(now),
    });
    const handler = createHttpHandler(runtime, { resolveIdentity: async () => null });
    const get = (name: string, headers: Record<string, string> = {}) => handler(new Request(`http://x/api/ops/${name}`, { headers }));
    return { runtime, tables, handler, get, logger, tick: (ms: number) => (now += ms) };
  }

  const ios = (version: string) => ({ "X-App-Platform": "ios", "X-App-Version": version });

  test("below the platform's minimum, every operation is refused update_required (426) with where to update", async () => {
    const { get } = setup();
    const refused = await get("things.list", ios("1.3.9"));
    expect(refused.status).toBe(426);
    expect(refused.headers.get("cache-control")).toBe("no-store");
    expect(await refused.json()).toEqual({
      error: {
        code: "update_required",
        message: "This version of the app is no longer supported. Update to continue.",
        details: { minimumVersion: "1.4.0", updateUrl: "https://apps.apple.com/app/id1" },
      },
    });
    expect(BUILTIN_REFUSALS.update_required).toEqual({ status: 426, message: "This version of the app is no longer supported. Update to continue." });
  });

  test("at or above the minimum, or with either header missing, nothing is gated", async () => {
    const { get } = setup();
    expect((await get("things.list", ios("1.4.0"))).status).toBe(200);
    expect((await get("things.list", ios("1.4"))).status).toBe(200);
    expect((await get("things.list", ios("2.0.0"))).status).toBe(200);
    expect((await get("things.list", { "X-App-Version": "0.0.1" })).status).toBe(200);
    expect((await get("things.list", { "X-App-Platform": "ios" })).status).toBe(200);
    expect((await get("things.list")).status).toBe(200);
  });

  test("each platform has its own minimum; a platform without one, or an unreadable version, is not gated", async () => {
    const { get } = setup();
    expect((await get("things.list", { "X-App-Platform": "android", "X-App-Version": "1.1.0" })).status).toBe(426);
    expect((await get("things.list", { "X-App-Platform": "ANDROID", "X-App-Version": "1.2.0" })).status).toBe(200);
    expect((await get("things.list", { "X-App-Platform": "web", "X-App-Version": "0.0.1" })).status).toBe(200);
    expect((await get("things.list", ios("unknown"))).status).toBe(200);
  });

  test("app.config is never gated, and tells the outdated app where to update", async () => {
    const { get } = setup();
    const answered = await get("app.config", ios("1.0.0"));
    expect(answered.status).toBe(200);
    expect(((await answered.json()) as { data: unknown }).data).toEqual({
      flags: {},
      minimumVersion: "1.4.0",
      updateUrl: "https://apps.apple.com/app/id1",
    });
  });

  test("the journal routes and unknown names are gated too", async () => {
    const { handler, get } = setup();
    expect((await get("_pending", ios("1.0.0"))).status).toBe(426);
    const undo = await handler(new Request("http://x/api/ops/_undo", { method: "POST", headers: ios("1.0.0"), body: "{}" }));
    expect(undo.status).toBe(426);
    expect((await get("nope.nope", ios("1.0.0"))).status).toBe(426);
  });

  test("reads the minimum at most every SETTING_CACHE_MS, and at once after settings.set in this process", async () => {
    const { get, tables, tick, runtime } = setup();
    const settingReads = () => tables.transactions.filter((mode) => mode === "plain").length;
    await get("things.list", ios("1.4.0"));
    await get("things.list", ios("1.4.0"));
    expect(settingReads()).toBe(1);
    // Another process raises the minimum: seen once the cache period passes.
    tables.settings.set("minimum_app_version", { ios: "1.5.0" });
    expect((await get("things.list", ios("1.4.0"))).status).toBe(200);
    tick(SETTING_CACHE_MS);
    expect((await get("things.list", ios("1.4.0"))).status).toBe(426);
    // This process lowers it: seen on the next request.
    await runtime.settings.set("minimum_app_version", { ios: "1.0.0" });
    expect((await get("things.list", ios("1.4.0"))).status).toBe(200);
  });

  test("no setting gates nothing; a failed read gates nothing and is logged", async () => {
    const empty = fakeTables();
    const { createRuntime: create, implement: impl } = opsFor<null>();
    const logger = memoryLogger();
    const runtime = create({ adapter: empty.adapter, operations: [impl(listThings, async () => ({ things: [] }))], logger });
    const handler = createHttpHandler(runtime, { resolveIdentity: async () => null });
    expect((await handler(new Request("http://x/api/ops/things.list", { headers: ios("0.0.1") }))).status).toBe(200);

    const broken = create({
      adapter: {
        transaction: async (mode, fn) => {
          if (mode === "plain") throw new Error('relation "ops_settings" does not exist');
          return fn({ db: null, query: async () => [] });
        },
      },
      operations: [impl(listThings, async () => ({ things: [] }))],
      logger,
    });
    const brokenHandler = createHttpHandler(broken, { resolveIdentity: async () => null });
    expect((await brokenHandler(new Request("http://x/api/ops/things.list", { headers: ios("0.0.1") }))).status).toBe(200);
    expect(logger.entries.map((entry) => entry.message)).toEqual(["could not read the minimum app version; the request was not gated"]);
  });

  test("settings.set refuses a malformed minimum or update link", async () => {
    const { runtime } = setup();
    await expect(runtime.settings.set("minimum_app_version", "1.4.0")).rejects.toThrow('setting "minimum_app_version" is an object of platform to string');
    await expect(runtime.settings.set("minimum_app_version", { ios: "latest" })).rejects.toThrow('"minimum_app_version.ios" must be a dotted version');
    await expect(runtime.settings.set("update_url", { ios: 5 })).rejects.toThrow('"update_url.ios" must be a non-empty string');
    await expect(runtime.settings.set("Bad Key", 1)).rejects.toThrow('setting key "Bad Key" must be');
    await expect(runtime.settings.set("app.theme", undefined)).rejects.toThrow('setting "app.theme" needs a value');
  });

  describe("the client", () => {
    test("calls onUpdateRequired once, however many calls are refused, and still refuses each", async () => {
      const { handler } = setup();
      let notified = 0;
      const client = createOpsClient({
        baseUrl: "http://x",
        appVersion: "1.0.0",
        platform: "ios",
        fetch: (url, init) => handler(new Request(url, init)),
        onUpdateRequired: () => {
          notified += 1;
        },
      });
      const first = await client.safeCall(listThings, {});
      expect(first.status === "refused" && [first.error.code, first.error.message]).toEqual([
        "update_required",
        "This version of the app is no longer supported. Update to continue.",
      ]);
      await expect(client.call(listThings, {})).rejects.toBeInstanceOf(OpError);
      await expect(client.pending()).rejects.toMatchObject({ code: "update_required" });
      expect(notified).toBe(1);
      // app.config still answers, with the store link for the update screen.
      expect(await client.call(appConfig, {})).toEqual({ flags: {}, minimumVersion: "1.4.0", updateUrl: "https://apps.apple.com/app/id1" });
    });

    test("is not called for other refusals, or for a 426 that is not update_required", async () => {
      let notified = 0;
      const answers = [
        new Response(JSON.stringify({ error: { code: "forbidden", message: "No." } }), { status: 403 }),
        new Response(JSON.stringify({ error: { code: "upgrade", message: "Use HTTP/2." } }), { status: 426 }),
      ];
      const client = createOpsClient({
        baseUrl: "http://x",
        fetch: async () => answers.shift()!,
        onUpdateRequired: () => {
          notified += 1;
        },
      });
      await client.safeCall(listThings, {});
      await client.safeCall(listThings, {});
      expect(notified).toBe(0);
    });

    test("a callback that throws does not change the refusal", async () => {
      const { handler } = setup();
      const client = createOpsClient({
        baseUrl: "http://x",
        appVersion: "1.0.0",
        platform: "ios",
        fetch: (url, init) => handler(new Request(url, init)),
        onUpdateRequired: () => {
          throw new Error("screen failed");
        },
      });
      const result = await client.safeCall(listThings, {});
      expect(result.status === "refused" && result.error.code).toBe("update_required");
    });
  });
});
