/**
 * @jest-environment node
 *
 * Feature flags without a database: how each mode evaluates, the percent
 * bucket's stability, `ctx.flags` in a handler, and `app.config` (over an
 * adapter that keeps the flags and settings tables in memory).
 */
import * as z from "zod";

import { appConfig, defineOperation } from "../src/index";
import { assertFlagSetting, flagBucket, isFlagOn } from "../src/server/flags";
import { opsFor } from "../src/server/index";
import { asCaller, refusalOf } from "../src/testing/index";
import { fakeTables, type FakeFlag } from "./fake-tables";

const flag = (mode: FakeFlag["mode"], extra: Partial<FakeFlag> = {}) => ({ name: "newCheckout", mode, percent: 0, userIds: [], ...extra });

describe("evaluating a flag", () => {
  test("on and off apply to everyone, signed in or not", () => {
    expect([isFlagOn(flag("on"), "alice"), isFlagOn(flag("on"), null)]).toEqual([true, true]);
    expect([isFlagOn(flag("off"), "alice"), isFlagOn(flag("off"), null)]).toEqual([false, false]);
  });

  test("users is on for the listed users only; a signed-out caller is never listed", () => {
    const users = flag("users", { userIds: ["alice", "carol"] });
    expect(["alice", "bob", "carol"].map((subject) => isFlagOn(users, subject))).toEqual([true, false, true]);
    expect(isFlagOn(users, null)).toBe(false);
  });

  test("percent is on below the caller's bucket; a signed-out caller gets off even at 100", () => {
    expect(isFlagOn(flag("percent", { percent: 100 }), "anyone")).toBe(true);
    expect(isFlagOn(flag("percent", { percent: 0 }), "anyone")).toBe(false);
    expect(isFlagOn(flag("percent", { percent: 100 }), null)).toBe(false);
    // alice's bucket for newCheckout is 6
    expect([6, 7].map((percent) => isFlagOn(flag("percent", { percent }), "alice"))).toEqual([false, true]);
  });

  test("an unknown flag is off", () => {
    expect(isFlagOn(null, "alice")).toBe(false);
  });
});

describe("the percent bucket", () => {
  test("is pinned: the same flag and user land in the same bucket on every server and every release", () => {
    expect(flagBucket("newCheckout", "alice")).toBe(6);
    expect(flagBucket("newCheckout", "bob")).toBe(60);
    expect(flagBucket("newCheckout", "carol")).toBe(40);
    expect(flagBucket("darkMode", "alice")).toBe(28);
    expect(flagBucket("darkMode", "user-00000001")).toBe(95);
    expect(flagBucket("ünïcode", "日本")).toBe(97);
  });

  test("is the same however often and in whatever order it is asked", () => {
    const users = Array.from({ length: 500 }, (_, i) => `user-${i}`);
    const first = users.map((user) => flagBucket("rollout", user));
    const reversed = [...users].reverse().map((user) => flagBucket("rollout", user)).reverse();
    expect(reversed).toEqual(first);
  });

  test("spreads users evenly, so a percent reaches about that share", () => {
    const users = Array.from({ length: 20_000 }, (_, i) => `user-${i}`);
    for (const percent of [1, 10, 25, 50, 90]) {
      const share = users.filter((user) => isFlagOn(flag("percent", { name: "rollout", percent }), user)).length / users.length;
      expect(Math.abs(share - percent / 100)).toBeLessThan(0.015);
    }
  });

  test("raising the percent only turns users on", () => {
    const users = Array.from({ length: 2_000 }, (_, i) => `user-${i}`);
    let previous = new Set<string>();
    for (let percent = 0; percent <= 100; percent += 5) {
      const on = new Set(users.filter((user) => isFlagOn(flag("percent", { name: "rollout", percent }), user)));
      for (const user of previous) expect(on.has(user)).toBe(true);
      previous = on;
    }
    expect(previous.size).toBe(users.length);
  });

  test("two flags at the same percent reach different users", () => {
    const users = Array.from({ length: 5_000 }, (_, i) => `user-${i}`);
    const a = users.filter((user) => flagBucket("flagA", user) < 50);
    const b = new Set(users.filter((user) => flagBucket("flagB", user) < 50));
    const both = a.filter((user) => b.has(user)).length / users.length;
    expect(Math.abs(both - 0.25)).toBeLessThan(0.03);
  });
});

describe("flag settings", () => {
  test.each([
    [{ mode: "sometimes" }, 'flag "x" needs a mode: "on", "off", "percent", "users"'],
    [{ mode: "percent", percent: 101 }, 'flag "x" percent must be a whole number from 0 to 100'],
    [{ mode: "percent", percent: 2.5 }, 'flag "x" percent must be a whole number from 0 to 100'],
    [{ mode: "users", userIds: ["alice", ""] }, 'flag "x" userIds must be a list of user ids'],
  ])("%j is refused", (setting, message) => {
    expect(() => assertFlagSetting("x", setting as never)).toThrow(message);
  });
});

describe("ctx.flags and app.config", () => {
  const checkoutPage = defineOperation({
    name: "checkout.page",
    title: "Checkout page",
    kind: "read",
    openWorld: false,
    access: "public",
    input: z.object({}),
    output: z.object({ newCheckout: z.boolean(), beta: z.boolean(), unknown: z.boolean() }),
  });
  const { implement, createRuntime } = opsFor<null>();
  const page = implement(checkoutPage, async (_input, ctx) => ({
    newCheckout: await ctx.flags.isOn("newCheckout"),
    beta: await ctx.flags.isOn("beta"),
    unknown: await ctx.flags.isOn("neverSet"),
  }));

  function setup() {
    const tables = fakeTables({
      flags: [
        { name: "newCheckout", mode: "percent", percent: 50 },
        { name: "beta", mode: "users", userIds: ["alice"] },
        { name: "maintenance", mode: "off" },
        { name: "search", mode: "on" },
      ],
      settings: {
        minimum_app_version: { ios: "1.4.0", android: "1.3.0" },
        update_url: { ios: "https://apps.apple.com/app/id1", android: "https://play.google.com/store/apps/details?id=x" },
      },
    });
    const runtime = createRuntime({ adapter: tables.adapter, operations: [page], logger: { info() {}, warn() {}, error() {} } });
    return { runtime, tables };
  }

  test("a handler reads flags evaluated for its caller; an unknown flag is off", async () => {
    const { runtime } = setup();
    // newCheckout buckets: alice 6, bob 60
    expect(await asCaller(runtime, { subject: "alice" }).data(checkoutPage, {})).toEqual({ newCheckout: true, beta: true, unknown: false });
    expect(await asCaller(runtime, { subject: "bob" }).data(checkoutPage, {})).toEqual({ newCheckout: false, beta: false, unknown: false });
    expect(await asCaller(runtime, null).data(checkoutPage, {})).toEqual({ newCheckout: false, beta: false, unknown: false });
  });

  test("app.config is built into every runtime, as a public read with no shared-cache lifetime", async () => {
    const { runtime } = setup();
    expect(runtime.get("app.config")).toBe(appConfig);
    expect(runtime.definitions).toContain(appConfig);
    expect(appConfig).toMatchObject({ name: "app.config", kind: "read", access: "public" });
    expect("cache" in appConfig).toBe(false);
  });

  test("app.config: every flag for the caller, and the minimum version and update link for its platform", async () => {
    const { runtime } = setup();
    const ios = await asCaller(runtime, { subject: "alice" }, { surface: "app", platform: "ios", appVersion: "1.0.0" }).data(appConfig, {});
    expect(ios).toEqual({
      flags: { beta: true, maintenance: false, newCheckout: true, search: true },
      minimumVersion: "1.4.0",
      updateUrl: "https://apps.apple.com/app/id1",
    });
    const android = await asCaller(runtime, { subject: "bob" }, { surface: "app", platform: "Android" }).data(appConfig, {});
    expect(android).toEqual({
      flags: { beta: false, maintenance: false, newCheckout: false, search: true },
      minimumVersion: "1.3.0",
      updateUrl: "https://play.google.com/store/apps/details?id=x",
    });
  });

  test("app.config signed out or with no platform: percent and users flags are off, no version", async () => {
    const { runtime } = setup();
    expect(await asCaller(runtime, null).data(appConfig, {})).toEqual({
      flags: { beta: false, maintenance: false, newCheckout: false, search: true },
      minimumVersion: null,
      updateUrl: null,
    });
    expect((await asCaller(runtime, null, { surface: "app", platform: "web" }).data(appConfig, {})).minimumVersion).toBeNull();
  });

  test("app.config is the app's only: other surfaces are refused, and the runtime will not take a second one", async () => {
    const { runtime } = setup();
    expect((await refusalOf(asCaller(runtime, null, { surface: "assistant" }).call(appConfig, {}))).code).toBe("forbidden");
    const mine = implement(appConfig, async () => ({ flags: {}, minimumVersion: null, updateUrl: null }));
    expect(() => createRuntime({ adapter: fakeTables().adapter, operations: [mine] })).toThrow('"app.config" is built into the runtime');
  });
});
