/**
 * @jest-environment node
 *
 * `tasks.complete` to a phone, through the app's own runtime, outbox and
 * tables, with Expo's answer faked at `fetch`. Needs
 * TEMPLATE_TEST_DATABASE_URL (`bun run db:local`).
 */
import { asCaller, refusalOf } from "@mrmeg/ops/testing";

import { pushPreferences, pushRegisterToken, pushSetPreference, pushSetQuietHours } from "@/core/notifications/operations";
import { completeTask, createTask } from "@/core/tasks/operations";
import { createAppRuntime, type AppRuntime } from "@/server/ops/runtime";
import { pushTarget } from "@/server/push/server";
import { taskEvents } from "@/server/tasks/effects";
import { alice, bob, describeDb, key, openTestDb, type TestDb } from "@/test/db";

const TOKENS = { phone: "ExponentPushToken[alice-phone]", tablet: "ExponentPushToken[alice-tablet]", bob: "ExponentPushToken[bob-phone]" };

describeDb("push notifications", () => {
  let db: TestDb;
  let runtime: AppRuntime;
  let sent: { to: string; title: string; body: string; data: unknown; interruptionLevel: string }[] = [];

  beforeAll(async () => {
    db = await openTestDb();
    runtime = createAppRuntime(db.adapter, { logger: { info() {}, warn() {}, error() {} } });
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });
  beforeEach(async () => {
    jest.spyOn(taskEvents, "log").mockImplementation(() => {});
    jest.spyOn(pushTarget, "fetch").mockImplementation(async (_url, init) => {
      const messages = JSON.parse(String(init?.body)) as typeof sent;
      sent.push(...messages);
      return Response.json({ data: messages.map((_, index) => ({ status: "ok", id: `ticket-${index}` })) });
    });
    await runtime.idle();
    await db.reset();
    sent = [];
    await register(alice, TOKENS.phone, "phone", "es-MX");
    await register(alice, TOKENS.tablet, "tablet", "en-US");
    await register(bob, TOKENS.bob, "bob", "en-US");
  });

  const as = (identity: typeof alice) => asCaller(runtime, identity);
  const register = (identity: typeof alice, token: string, deviceId: string, locale: string) =>
    as(identity).data(pushRegisterToken, { provider: "expo", token, deviceId, platform: "ios", locale, revision: Date.now() }, key());
  const complete = async (deviceId?: string) => {
    const task = await as(alice).data(createTask, { title: "Water the plants" }, key());
    await as(alice).call(completeTask, { id: task.id, deviceId });
    await runtime.idle();
    return task;
  };

  test("a completed task reaches the owner's other devices, in each one's language", async () => {
    await complete("phone");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: TOKENS.tablet,
      title: "Task completed",
      data: { platformPush: { kind: "task.completed", recipientId: alice.subject } },
    });
    // What she wrote never leaves for Expo, Apple or a lock screen.
    expect(JSON.stringify(sent)).not.toContain("Water the plants");
  });

  test("completed elsewhere, it reaches every device of the owner and nobody else's", async () => {
    await complete();
    expect(sent.map(({ to, title }) => [to, title]).sort()).toEqual([
      [TOKENS.phone, "Tarea completada"],
      [TOKENS.tablet, "Task completed"],
    ]);
  });

  test("completing a done task again sends nothing", async () => {
    const task = await complete();
    sent = [];
    await as(alice).call(completeTask, { id: task.id });
    await runtime.idle();
    expect(sent).toEqual([]);
  });

  test("turned off, none is sent; the preference is the person's own", async () => {
    await as(alice).call(pushSetPreference, { kind: "task.completed", enabled: false });
    await complete();
    expect(sent).toEqual([]);
    expect((await as(alice).data(pushPreferences, {})).kinds).toEqual([{ kind: "task.completed", enabled: false }]);
    expect((await as(bob).data(pushPreferences, {})).kinds).toEqual([{ kind: "task.completed", enabled: true }]);
  });

  test("inside quiet hours it arrives without a sound", async () => {
    const hour = new Date().getUTCHours();
    const at = (value: number) => `${String((value + 24) % 24).padStart(2, "0")}:00`;
    await as(alice).call(pushSetQuietHours, { quietHours: { start: at(hour - 1), end: at(hour + 2), timeZone: "UTC" } });
    await complete("phone");
    expect(sent[0]).toMatchObject({ interruptionLevel: "passive" });
    expect(sent[0]).not.toHaveProperty("sound");
  });

  test("a kind nobody declared is refused", async () => {
    expect(await refusalOf(as(alice).call(pushSetPreference, { kind: "made.up", enabled: false }))).toMatchObject({ code: "invalid_input" });
  });
});
