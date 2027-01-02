/** @jest-environment node */
import postgres from "postgres";
import * as z from "zod";
import { defineOperation, type AnyOperation, type InputOf } from "@mrmeg/ops";
import { install as installOps, opsFor, type OpsAdapter, type Runtime } from "@mrmeg/ops/server";
import { readOutbox } from "@mrmeg/ops/testing";
import { defineNotification, notificationAction } from "../kinds";
import { inbox, markRead, preferences, registerToken, setPreference, setQuietHours, unregisterToken } from "../operations";
import { createPushServer } from "./index";

const url = process.env.PLATFORM_TEST_DATABASE_URL;
const describeDb = url || process.env.REQUIRE_TEST_DB === "1" ? describe : describe.skip;
type Identity = { subject: string };
type Db = postgres.TransactionSql;
const nowInQuietHours = Date.parse("2026-11-01T06:30:00Z");
const token = (n: number) => `ExpoPushToken[device_${n}]`;
let revision = 1;
const registration = (n: number, deviceId = `device-${n}`) => ({
  provider: "expo" as const, revision: ++revision, token: token(n), platform: "ios" as const, deviceId, locale: "es-MX",
});
const release = (n: number, deviceId = `device-${n}`) => ({
  provider: "expo" as const, token: token(n), platform: "ios" as const, deviceId, revision: ++revision,
});
const alice = { subject: "alice" };
const bob = { subject: "bob" };
const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
const action = notificationAction<{ task?: string }, typeof markRead>({
  id: "read-task",
  title: "Mark read",
  operation: markRead,
  input: () => ({ id: "12345678-1234-4000-8000-123456789abc" }),
});
const kinds = [
  defineNotification({
    kind: "task.completed",
    strings: { en: { title: "Completed", body: "{task}" }, es: { title: "Listo", body: "{task}" } },
    urgency: "time-sensitive", mutable: true, inbox: true,
    push: {
      strings: { en: { title: "Completed", body: "Open the app" }, es: { title: "Listo", body: "Abre la app" } },
      data: () => ({ from: "push" }),
    },
  }),
  defineNotification({
    kind: "security-alert",
    strings: { en: { title: "Security", body: "Check your account" } },
    urgency: "time-sensitive", mutable: false, actions: [action],
  }),
];
const enqueue = defineOperation({
  name: "test.notify", title: "Queue a notification", kind: "update", access: "user", openWorld: false,
  input: z.object({ kind: z.string().default("task.completed"), exceptDeviceId: z.string().optional() }),
  output: z.object({ id: z.uuid() }),
});
const queueApple = defineOperation({
  name: "test.apple", title: "Queue a widget reload", kind: "update", access: "user", openWorld: false,
  input: z.object({}), output: z.object({ id: z.uuid() }),
});
const { createRuntime, implement } = opsFor<Db, Identity>();

describeDb("platform on Postgres", () => {
  let sql: postgres.Sql;
  let adapter: OpsAdapter<Db>;
  let server: ReturnType<typeof createPushServer<Db, Identity>>;
  let runtime: Runtime<Db, Identity>;
  let schema: string;
  let clock: number;
  let failSettlement: boolean;
  const fetcher = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();

  async function call<C extends AnyOperation>(definition: C, input: InputOf<C>, identity: Identity | null = alice, clientIp = "127.0.0.1") {
    const result = await runtime.call(definition, input, { identity, clientIp });
    if (result.status !== "done") throw new Error("Unexpected confirmation");
    return result.data;
  }
  async function tokens() {
    return sql<{ token: string; user_id: string | null }[]>`select token, user_id from ${sql(schema)}.platform_push_tokens order by token collate "C"`;
  }
  function sendTickets(input: RequestInit | undefined) {
    const messages = JSON.parse(String(input?.body)) as unknown[];
    return Response.json({ data: messages.map(() => ({ status: "ok", id: crypto.randomUUID() })) });
  }

  beforeAll(async () => {
    if (!url) throw new Error("REQUIRE_TEST_DB=1 needs PLATFORM_TEST_DATABASE_URL");
    const parsed = new URL(url);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname) || !/test/i.test(parsed.pathname)) {
      throw new Error("PLATFORM_TEST_DATABASE_URL must point to a local test database");
    }
    schema = `platform_test_${crypto.randomUUID().replace(/-/g, "")}`;
    sql = postgres(url, { max: 6, connection: { search_path: schema }, onnotice: () => {} });
    await sql`create schema ${sql(schema)}`;
    const isolation = { read: "isolation level repeatable read read only", write: "isolation level serializable", plain: "isolation level read committed" };
    adapter = {
      async transaction(mode, fn) {
        return await sql.begin(isolation[mode], (db) => fn({
          db,
          async query<Row>(text: string, params = []) {
            if (failSettlement && text.trimStart().startsWith("update") && text.includes("ops_outbox") && text.includes("delivered_at")) {
              failSettlement = false;
              throw new Error("simulated lost settlement");
            }
            return await db.unsafe(text, [...params]) as unknown as Row[];
          },
        })) as Awaited<ReturnType<typeof fn>>;
      },
    };
    await installOps(adapter);
    server = createPushServer<Db, Identity>({
      adapter, kinds,
      expo: { fetch: fetcher, now: () => new Date(clock), accessToken: "test-access", logger },
      apple: { credentials: undefined },
    });
    await server.install();
  });
  afterAll(async () => {
    if (sql) {
      await sql`drop schema ${sql(schema)} cascade`;
      await sql.end();
    }
  });
  beforeEach(async () => {
    clock = nowInQuietHours;
    failSettlement = false;
    fetcher.mockReset();
    fetcher.mockImplementation(async (_url, init) => sendTickets(init));
    for (const log of [logger.info, logger.warn, logger.error]) log.mockClear();
    await sql.unsafe("truncate platform_push_tokens, platform_notification_prefs, platform_quiet_hours, platform_inbox, ops_outbox, ops_journal");
    runtime = createRuntime({
      adapter, logger, now: () => new Date(clock),
      outbox: { deliverAfterCommit: false, backoffMs: () => 1000, leaseMs: 30_000 },
      effects: server.effects,
      operations: [
        ...server.operations,
        implement(enqueue, async ({ kind, exceptDeviceId }, ctx) => ({
          id: ctx.effects.enqueue(server.notify, { kind, exceptDeviceId, to: [ctx.identity.subject, ctx.identity.subject], data: { task: "Research" } }),
        })),
        implement(queueApple, async (_input, ctx) => ({
          id: ctx.effects.enqueue(server.widgets.reload, { to: ctx.identity.subject, token: "a".repeat(64) }),
        })),
      ],
    });
  });

  test("installs idempotently and leaves foreign names untouched", async () => {
    expect(await server.install()).toMatchObject({ version: 1, applied: [] });
    expect(await server.status()).toMatchObject({ installed: true, version: 1 });
    await sql.unsafe("create table foreign_inbox (id text)");
    const other = createPushServer({ adapter, kinds, prefix: "foreign_", schema });
    await expect(other.install()).rejects.toThrow("already in use");
    expect(await other.uninstall()).toMatchObject({ skipped: [`"${schema}"."foreign_inbox"`], dropped: [] });
    await sql.unsafe("drop table foreign_inbox");
    const alternate = createPushServer({ adapter, kinds, prefix: "custom_", schema });
    expect(await alternate.install()).toMatchObject({ applied: [1] });
    expect((await alternate.uninstall()).dropped).toHaveLength(4);
    expect(await alternate.status()).toMatchObject({ installed: false });
  });

  test("transfers a token, detaches while signed out, limits public abuse, and returns uniform acknowledgments", async () => {
    expect(await call(registerToken, registration(1), null)).toEqual({ ok: true });
    expect(await tokens()).toEqual([{ token: token(1), user_id: null }]);
    await call(registerToken, registration(1));
    await call(registerToken, registration(1), bob);
    expect(await call(unregisterToken, release(1), alice)).toEqual({ ok: true });
    expect(await tokens()).toEqual([{ token: token(1), user_id: "bob" }]);
    expect(await call(unregisterToken, release(99), null)).toEqual({ ok: true });
    expect(await call(unregisterToken, release(1), null)).toEqual({ ok: true });
    expect(await tokens()).toEqual([{ token: token(1), user_id: null }, { token: token(99), user_id: null }]);
    await call(registerToken, registration(1));
    await call(registerToken, registration(1), null);
    expect((await tokens())[0]).toEqual({ token: token(1), user_id: null });
    const request = { identity: null, clientIp: "198.51.100.2", idempotencyKey: "stable-request" };
    const second = registration(2);
    const first = await runtime.call(registerToken, second, request);
    const replay = await runtime.call(registerToken, second, request);
    expect(first).toMatchObject({ replayed: false });
    expect(replay).toMatchObject({ replayed: true });
    await expect(runtime.call(registerToken, registration(3), request)).rejects.toMatchObject({ code: "conflict" });
    const journal = await sql.unsafe("select input::text from ops_journal where operation = 'push.registerToken'");
    expect(JSON.stringify(journal)).not.toContain("ExpoPushToken");
    const bad = { ...registration(1), token: "not-an-expo-token" };
    for (let i = 0; i < 30; i++) {
      await expect(call(registerToken, bad, null, "198.51.100.1")).rejects.toMatchObject({ code: "invalid_input" });
    }
    await expect(call(registerToken, registration(1), null, "198.51.100.1")).rejects.toMatchObject({ code: "rate_limited" });
  });

  test("combines mutable preferences and quiet hours, excludes the originating device, and records a localized inbox item", async () => {
    await call(registerToken, registration(1));
    await call(registerToken, registration(2));
    await call(setQuietHours, { quietHours: { start: "22:00", end: "07:00", timeZone: "America/New_York" } });
    expect(await call(preferences, {})).toEqual({
      kinds: [{ kind: "task.completed", enabled: true }],
      quietHours: { start: "22:00", end: "07:00", timeZone: "America/New_York" },
    });
    await expect(call(setPreference, { kind: "security-alert", enabled: false })).rejects.toMatchObject({ code: "invalid_input" });
    await expect(call(setPreference, { kind: "missing", enabled: false })).rejects.toMatchObject({ code: "invalid_input" });
    await call(enqueue, { exceptDeviceId: "device-1" });
    expect(await runtime.sweep()).toMatchObject({ delivered: 2 });
    const messages = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(messages).toMatchObject([{
      to: token(2), title: "Listo", body: "Abre la app", interruptionLevel: "passive",
      data: { platformPush: { recipientId: "alice", kind: "task.completed", data: { from: "push" } } }, ttl: 86_400,
    }]);
    expect(JSON.stringify(messages)).not.toContain("Research");
    expect(messages[0]).not.toHaveProperty("sound");
    const { items: [item] } = await call(inbox, {});
    expect(item).toMatchObject({ title: "Listo", body: "Research", data: { task: "Research" }, read: false });
    await call(markRead, { id: item!.id }, bob);
    expect((await call(inbox, {})).items[0]?.read).toBe(false);
    await call(markRead, { id: item!.id });
    expect((await call(inbox, {})).items[0]?.read).toBe(true);
    await call(setPreference, { kind: "task.completed", enabled: false });
    await call(enqueue, {});
    await runtime.sweep();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect((await call(inbox, {})).items).toHaveLength(1);
    await call(enqueue, { kind: "security-alert" });
    await runtime.sweep();
    expect(JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body))[0]).toMatchObject({ interruptionLevel: "time-sensitive", categoryId: "security_2dalert" });
  });

  test("retry after lost fan-out settlement writes one inbox row and sends once", async () => {
    await call(registerToken, registration(1));
    await call(enqueue, {});
    failSettlement = true;
    await expect(runtime.sweep()).rejects.toThrow("simulated lost settlement");
    expect(fetcher).not.toHaveBeenCalled();
    expect((await call(inbox, {})).items).toHaveLength(1);
    clock += 30_001;
    expect(await runtime.sweep()).toMatchObject({ delivered: 2 });
    expect((await call(inbox, {})).items).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await runtime.sweep()).toMatchObject({ delivered: 0 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  test("drops fan-out messages after a token transfers or returns to its old owner", async () => {
    await call(registerToken, registration(1));
    await call(registerToken, registration(2));
    await call(enqueue, {});
    await runtime.sweep({ limit: 1 });
    await call(registerToken, registration(1), bob);
    await call(registerToken, registration(2), bob);
    await call(registerToken, registration(2), alice);
    expect(await runtime.sweep()).toMatchObject({ delivered: 1 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  test("isolates a 429 and 5xx retry to its own batch after a 101-device fan-out", async () => {
    for (let n = 0; n < 101; n++) {
      await call(registerToken, registration(n), alice, `198.51.100.${Math.floor(n / 25) + 1}`);
    }
    const attempts: string[][] = [];
    let smallAttempt = 0;
    fetcher.mockImplementation(async (_url, init) => {
      const messages = JSON.parse(String(init?.body)) as { to: string }[];
      attempts.push(messages.map(({ to }) => to));
      if (messages.length === 1 && smallAttempt++ < 2) {
        return new Response("provider error", { status: smallAttempt === 1 ? 429 : 503 });
      }
      return sendTickets(init);
    });
    await call(enqueue, {});
    expect(await runtime.sweep()).toMatchObject({ delivered: 2, retried: 1 });
    clock += 1000;
    expect(await runtime.sweep()).toMatchObject({ delivered: 0, retried: 1 });
    clock += 1000;
    expect(await runtime.sweep()).toMatchObject({ delivered: 1, retried: 0 });
    expect(attempts.map((batch) => batch.length).sort()).toEqual([1, 1, 1, 100]);
    expect(new Set(attempts.filter((batch) => batch.length === 1).flat()).size).toBe(1);
    expect((await readOutbox(runtime)).filter(({ effect }) => effect === "push.checkReceipts")).toHaveLength(2);
  });

  test("cleans up tokens from tickets and delayed receipts without revoking a transferred token", async () => {
    for (let n = 1; n <= 3; n++) await call(registerToken, registration(n));
    const ids = new Map<string, string>();
    fetcher.mockImplementationOnce(async (_url, init) => Response.json({
      data: (JSON.parse(String(init?.body)) as { to: string }[]).map(({ to }) => {
        if (to === token(1)) return { status: "error", details: { error: "DeviceNotRegistered" }, message: to };
        const id = crypto.randomUUID();
        ids.set(to, id);
        return { status: "ok", id };
      }),
    }));
    await call(enqueue, {});
    await runtime.sweep();
    expect(await tokens()).toEqual([{ token: token(2), user_id: "alice" }, { token: token(3), user_id: "alice" }]);
    await call(registerToken, registration(3), bob);
    clock += 899_999;
    expect(await runtime.sweep()).toMatchObject({ delivered: 0 });
    clock += 1;
    fetcher.mockImplementationOnce(async (url, init) => {
      expect(String(url)).toContain("getReceipts");
      expect(JSON.parse(String(init?.body)).ids.sort()).toEqual([...ids.values()].sort());
      return Response.json({
        data: Object.fromEntries([...ids.values()].map((id) => [id, { status: "error", details: { error: "DeviceNotRegistered" } }])),
      });
    });
    expect(await runtime.sweep()).toMatchObject({ delivered: 1 });
    expect(await tokens()).toEqual([{ token: token(3), user_id: "bob" }]);
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain(token(1));
    expect(logger.warn).toHaveBeenCalledWith("Expo declined individual notifications", { count: 1, phase: "ticket", errors: ["DeviceNotRegistered"] });
  });

  test("fails permanent Expo requests and missing APNs env once, without logging payloads", async () => {
    await call(registerToken, registration(1));
    await call(enqueue, {});
    await call(queueApple, {});
    fetcher.mockResolvedValueOnce(new Response(token(1), { status: 400 }));
    expect(await runtime.sweep()).toMatchObject({ delivered: 1, retried: 0, dead: 2 });
    const failed = (await readOutbox(runtime)).filter(({ status }) => status === "dead");
    expect(failed).toEqual(expect.arrayContaining([
      expect.objectContaining({ attempts: 1, lastError: "APNs is not configured" }),
      expect.objectContaining({ attempts: 1, lastError: "Expo send rejected the request (HTTP 400)" }),
    ]));
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain(token(1));
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain("Research");
  });

  test("holds no connection while Expo answers", async () => {
    await call(registerToken, registration(1));
    for (let n = 0; n < 8; n++) await call(enqueue, {});
    let release!: () => void;
    const answered = new Promise<void>((resolve) => { release = resolve; });
    fetcher.mockImplementation(async (_url, init) => {
      await answered;
      return sendTickets(init);
    });
    await runtime.sweep({ limit: 8 });
    // More sends at once than the pool has connections (6).
    const sweeps = Array.from({ length: 8 }, () => runtime.sweep({ limit: 1 }));
    while (fetcher.mock.calls.length < 8) await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await sql`select 1 as one`).toEqual([{ one: 1 }]);
    release();
    await Promise.all(sweeps);
    expect(fetcher).toHaveBeenCalledTimes(8);
  });

  test("a token of another Expo project costs only its own message", async () => {
    for (let n = 1; n <= 3; n++) await call(registerToken, registration(n));
    const accepted: string[] = [];
    fetcher.mockImplementation(async (_url, init) => {
      const to = (JSON.parse(String(init?.body)) as { to: string }[]).map((message) => message.to);
      if (to.length > 1 && to.includes(token(2))) {
        return Response.json({ errors: [{
          code: "PUSH_TOO_MANY_EXPERIENCE_IDS", message: "mixed",
          details: { "@me/app": [token(1), token(3)], "@other/app": [token(2)] },
        }] }, { status: 400 });
      }
      if (to.includes(token(2))) return new Response("no", { status: 403 });
      accepted.push(...to);
      return sendTickets(init);
    });
    await call(enqueue, {});
    expect(await runtime.sweep()).toMatchObject({ dead: 1, retried: 0 });
    expect(accepted.sort()).toEqual([token(1), token(3)]);
  });

  test("details in a shape it does not know cost neither the tickets nor the receipts", async () => {
    for (let n = 1; n <= 3; n++) await call(registerToken, registration(n));
    const ids = ["first", "second"];
    fetcher.mockResolvedValueOnce(Response.json({ data: [
      { status: "error", details: {} }, ...ids.map((id) => ({ status: "ok", id })),
    ] }));
    await call(enqueue, {});
    expect(await runtime.sweep()).toMatchObject({ dead: 0, retried: 0 });
    clock += 900_000;
    fetcher.mockResolvedValueOnce(Response.json({ data: {
      first: { status: "error", details: { apns: { reason: "x" }, error: 7 } },
      second: { status: "error", details: { error: "DeviceNotRegistered" } },
    } }));
    expect(await runtime.sweep()).toMatchObject({ delivered: 1 });
    expect(await tokens()).toHaveLength(2);
  });

  test("no push token is kept in the outbox, and a failing query is not quoted", async () => {
    await call(registerToken, registration(1));
    await call(enqueue, {});
    await runtime.sweep();
    expect(JSON.stringify(await readOutbox(runtime))).not.toContain("ExpoPushToken");
    await call(queueApple, {});
    const quoting: OpsAdapter<Db> = {
      transaction: () => Promise.reject(Object.assign(new Error("Failed query params: alice"), { cause: Object.assign(new Error("x"), { code: "42P01" }) })),
    };
    const broken = createPushServer<Db, Identity>({ adapter: quoting, kinds, expo: { fetch: fetcher } });
    const meta = { id: crypto.randomUUID(), attempt: 1, enqueue: () => "" };
    await expect(broken.notify.handler({ kind: "task.completed", to: "alice", data: {} }, meta))
      .rejects.toThrow(/^Platform database query failed \(SQLSTATE 42P01\)$/);
  });

  test("signing out releases the phone's Apple tokens with its Expo token, and no one else's", async () => {
    const apple = (n: number, deviceId: string) => ({
      provider: "apns-widget" as const, token: String(n).repeat(64), platform: "ios" as const, deviceId, revision: ++revision,
    });
    await call(registerToken, registration(1));
    await call(registerToken, apple(1, "device-1"));
    await call(registerToken, apple(2, "device-2"));
    await call(registerToken, apple(3, "device-1"), bob);
    await call(unregisterToken, release(1), null);
    expect(Object.fromEntries((await tokens()).map((row) => [row.token.slice(0, 1), row.user_id])))
      .toEqual({ 1: null, 2: "alice", 3: "bob", E: null });
  });

  test("a release or a registration that arrives late changes nothing", async () => {
    await call(registerToken, registration(1));
    const lateRelease = release(1);
    const lateRegistration = registration(1);
    await call(registerToken, registration(1), bob);
    await call(unregisterToken, lateRelease, null);
    await call(registerToken, lateRegistration, alice);
    expect(await tokens()).toEqual([{ token: token(1), user_id: "bob" }]);

    // Given up by the phone, released, and only then received.
    const abandoned = registration(2);
    await call(unregisterToken, release(2), null);
    await call(registerToken, abandoned, alice);
    expect((await tokens())[1]).toEqual({ token: token(2), user_id: null });
    await call(registerToken, registration(2), bob);
    expect((await tokens())[1]).toEqual({ token: token(2), user_id: "bob" });
  });

  test("the next person's registration takes the last one's Apple tokens from the phone too", async () => {
    await call(registerToken, registration(1));
    await call(registerToken, { provider: "apns-widget", token: "a".repeat(64), platform: "ios", deviceId: "device-1", revision: ++revision });
    await call(registerToken, registration(1), bob);
    expect(await tokens()).toEqual([{ token: token(1), user_id: "bob" }, { token: "a".repeat(64), user_id: null }]);
  });

  test("an Apple token that arrives after its phone was released or changed hands attaches nobody", async () => {
    const apple = (letter: string) => ({
      provider: "apns-widget" as const, token: letter.repeat(64), platform: "ios" as const, deviceId: "device-1", revision: ++revision,
    });
    const owners = async () => Object.fromEntries((await tokens()).map((row) => [row.token.slice(0, 1), row.user_id]));
    await call(registerToken, registration(1));
    const beforeRelease = apple("a");
    await call(unregisterToken, release(1));
    expect(await call(registerToken, beforeRelease)).toEqual({ ok: true });
    expect(await owners()).toEqual({ E: null });

    const beforeBob = apple("b");
    await call(registerToken, registration(1), bob);
    await call(registerToken, beforeBob);
    expect(await owners()).toEqual({ E: "bob" });
    // His own may arrive in any order, and a later one of anyone's counts.
    const bobs = apple("c");
    await call(registerToken, registration(1), bob);
    await call(registerToken, bobs, bob);
    await call(registerToken, apple("d"));
    expect(await owners()).toEqual({ E: "bob", c: "bob", d: "alice" });
  });

  test("a release reaches Apple tokens whose phone never got its Expo registration through", async () => {
    const widget = (letter: string) => ({
      provider: "apns-widget" as const, token: letter.repeat(64), platform: "ios" as const, deviceId: "device-1", revision: ++revision,
    });
    const owners = async () => Object.fromEntries((await tokens()).map((row) => [row.token.slice(0, 1), row.user_id]));
    const stuck = registration(1);
    await call(registerToken, widget("a"));
    await call(registerToken, { ...widget("b"), deviceId: "device-2" });
    // Without a session, a device id alone detaches nobody's.
    await call(unregisterToken, release(1), null);
    expect(await owners()).toEqual({ E: null, a: "alice", b: "alice" });
    const lateRelease = release(1);
    await call(unregisterToken, release(1));
    await call(registerToken, stuck);
    expect(await owners()).toEqual({ E: null, a: null, b: "alice" });
    // The next person's stay, also when an older release arrives after them.
    await call(registerToken, widget("a"), bob);
    await call(unregisterToken, lateRelease, null);
    expect((await owners()).a).toBe("bob");
  });

  test("a release that arrives after the same person signed in again leaves their Apple tokens alone", async () => {
    const widget = () => ({
      provider: "apns-widget" as const, token: "a".repeat(64), platform: "ios" as const, deviceId: "device-1", revision: ++revision,
    });
    await call(registerToken, widget());
    const lateRelease = release(1);
    await call(registerToken, registration(1));
    await call(registerToken, widget());
    await call(unregisterToken, lateRelease);
    expect((await tokens()).map((row) => row.user_id)).toEqual(["alice", "alice"]);
    // Also when their Expo registration never got through.
    await sql.unsafe("delete from platform_push_tokens where provider = 'expo'");
    await call(unregisterToken, lateRelease);
    expect((await tokens()).find((row) => row.token.startsWith("a"))?.user_id).toBe("alice");
  });

  test("a new Expo token for the same person does not turn away their Apple token that arrives late", async () => {
    await call(registerToken, registration(1));
    const late = { provider: "apns-widget" as const, token: "a".repeat(64), platform: "ios" as const, deviceId: "device-1", revision: ++revision };
    await call(unregisterToken, release(1));
    await call(registerToken, registration(2, "device-1"));
    await call(registerToken, late);
    expect((await tokens()).find((row) => row.token.startsWith("a"))?.user_id).toBe("alice");
  });

  test("a receipt about an earlier registration does not remove the one made since", async () => {
    await call(registerToken, registration(1));
    fetcher.mockResolvedValueOnce(Response.json({ data: [{ status: "ok", id: "one" }] }));
    await call(enqueue, {});
    await runtime.sweep();
    clock += 900_000;
    fetcher.mockImplementationOnce(async () => {
      await call(registerToken, registration(1));
      return Response.json({ data: { one: { status: "error", details: { error: "DeviceNotRegistered" } } } });
    });
    await runtime.sweep();
    expect(await tokens()).toEqual([{ token: token(1), user_id: "alice" }]);
  });

  test("a phone that has not registered for 90 days gets nothing until it does", async () => {
    await call(registerToken, registration(1));
    clock += 91 * 86_400_000;
    await call(enqueue, {});
    await runtime.sweep();
    expect(fetcher).not.toHaveBeenCalled();
    await call(registerToken, registration(1));
    await call(enqueue, {});
    await runtime.sweep();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  test("a delivery sent twice replaces itself on the phone", async () => {
    await call(registerToken, registration(1));
    await call(registerToken, { ...registration(2), platform: "android" });
    await call(enqueue, {});
    await runtime.sweep({ limit: 1 });
    failSettlement = true;
    await expect(runtime.sweep()).rejects.toThrow("simulated lost settlement");
    clock += 30_001;
    await runtime.sweep();
    const [first, second] = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)) as { tag: string; collapseId?: string }[]);
    expect(second).toEqual(first);
    expect(first!.every(({ tag }) => /^expo-platform\/alice\/[0-9a-f-]{36}$/.test(tag))).toBe(true);
    expect(first!.map(({ tag, collapseId }) => collapseId !== undefined && tag.endsWith(`/${collapseId}`)).sort()).toEqual([false, true]);
  });
});
