/**
 * @jest-environment node
 *
 * Domain events from a handler to the analytics table, through the app's own
 * runtime and outbox, and the trackers' ingest route beside them. Needs
 * TEMPLATE_TEST_DATABASE_URL (`bun run db:local`).
 */
import * as z from "zod";

import type { AnalyticsServer } from "@mrmeg/expo-analytics/server";
import { defineOperation } from "@mrmeg/ops";
import { createAssistantTools } from "@mrmeg/ops/mcp";
import { asCaller, readOutbox } from "@mrmeg/ops/testing";

import { addSampleTasks, completeTask, createTask, removeTask, reopenTask } from "@/core/tasks/operations";
import { createAnalyticsRouteHandler } from "@/server/analytics/http";
import { createAppAnalytics } from "@/server/analytics/server";
import { analyticsTarget, analyticsTrack, track } from "@/server/analytics/track";
import { setTokenVerifier } from "@/server/api/shared/auth";
import { resetAuthBootstrap } from "@/server/api/shared/authBootstrap";
import { implement } from "@/server/ops/ops";
import { operations } from "@/server/ops/registry";
import { createAppRuntime, type AppRuntime } from "@/server/ops/runtime";
import { taskEvents } from "@/server/tasks/effects";
import { alice, describeDb, key, openTestDb, type TestDb } from "@/test/db";

const TASK = "00000000-0000-4000-8000-000000000001";

/** Queues an event, then fails: its transaction rolls back. */
const failAfterTrack = defineOperation({
  name: "tasks.failAfterTrack",
  title: "Fail after tracking",
  kind: "update",
  openWorld: false,
  access: "user",
  input: z.object({}),
  output: z.object({}),
});
const failAfterTrackHandler = implement(failAfterTrack, async (_input, ctx) => {
  track(ctx, "task_completed", { task_id: TASK });
  throw new Error("the write failed");
});

describeDb("analytics events", () => {
  let db: TestDb;
  let runtime: AppRuntime;
  let analytics: AnalyticsServer;

  beforeAll(async () => {
    db = await openTestDb();
    analytics = createAppAnalytics(db);
    runtime = createAppRuntime(db.adapter, {
      operations: [...operations, failAfterTrackHandler],
      logger: { info() {}, warn() {}, error() {} },
    });
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });
  beforeEach(async () => {
    jest.spyOn(taskEvents, "log").mockImplementation(() => {});
    jest.spyOn(analyticsTarget, "server").mockImplementation(() => analytics);
    await runtime.idle();
    await db.reset();
  });

  const app = () => asCaller(runtime, alice);
  /** Every stored event, oldest first, once the outbox has been delivered. */
  const events = async () => {
    await runtime.idle();
    const rows = await db.client`
      select name, user_id, platform, properties from analytics_events order by received_at, name`;
    return rows.map((row) => ({ ...row }));
  };

  test("a completed task is one event with the caller and the surface", async () => {
    const task = await app().data(createTask, { title: "Pay rent" }, key());
    await app().call(completeTask, { id: task.id });
    // Already done: nothing happened, so nothing is counted.
    await app().call(completeTask, { id: task.id });

    const completed = (await events()).filter((event) => event.name === "task_completed");
    expect(completed).toEqual([
      {
        name: "task_completed",
        user_id: alice.subject,
        platform: "server",
        properties: { task_id: task.id, surface: "app" },
      },
    ]);
  });

  test("create, reopen, remove and an action's sub-calls each count what they did", async () => {
    const task = await app().data(createTask, { title: "Pay rent" }, key());
    await app().call(completeTask, { id: task.id });
    await app().call(reopenTask, { id: task.id });
    await app().call(removeTask, { id: task.id });
    await app().call(addSampleTasks, { titles: ["One", "Two", "Three"] }, key());

    const names = (await events()).map((event) => event.name).sort();
    expect(names).toEqual([
      "task_completed",
      "task_created",
      "task_created",
      "task_created",
      "task_created",
      "task_removed",
      "task_reopened",
    ]);
  });

  test("a call through the assistant's tool list is recorded with its surface", async () => {
    const task = await app().data(createTask, { title: "Water the plants" }, key());
    const tools = createAssistantTools(runtime);
    const result = await tools.callTool("tasks_complete", { id: task.id }, { identity: alice, connectionId: "claude-1" });
    expect(result.isError).toBe(false);

    const completed = (await events()).filter((event) => event.name === "task_completed");
    expect(completed).toEqual([
      expect.objectContaining({ user_id: alice.subject, properties: { task_id: task.id, surface: "assistant" } }),
    ]);
  });

  test("a rolled-back write counts nothing", async () => {
    await expect(app().call(failAfterTrack, {})).rejects.toThrow();
    expect(await events()).toEqual([]);
    expect(await readOutbox(runtime)).toEqual([]);
  });

  test("a redelivered effect is counted once, at the time it happened", async () => {
    const id = crypto.randomUUID();
    const occurredAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const input = { name: "task_completed", userId: alice.subject, properties: { surface: "app" }, occurredAt };
    await analyticsTrack.handler(input, { id, attempt: 1 });
    await analyticsTrack.handler(input, { id, attempt: 2 });

    const rows = await db.client`select id, occurred_at from analytics_events`;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(id);
    expect(new Date(rows[0]!.occurred_at as string).toISOString()).toBe(occurredAt);
  });

  test("an event the outbox delivers carries the outbox row's id", async () => {
    await app().data(createTask, { title: "Pay rent" }, key());
    await runtime.idle();
    const queued = (await readOutbox(runtime)).filter((row) => row.effect === analyticsTrack.name);
    const stored = await db.client`select id from analytics_events`;
    expect(queued).toHaveLength(1);
    expect(stored.map((row) => row.id)).toEqual(queued.map((row) => row.id));
  });

  test("a database error leaves the event in the outbox to be tried again", async () => {
    jest.spyOn(analytics, "track").mockRejectedValue(new Error("connection lost"));
    await app().data(createTask, { title: "Pay rent" }, key());
    await runtime.idle();
    const [row] = (await readOutbox(runtime)).filter((entry) => entry.effect === analyticsTrack.name);
    expect(row!.status).toBe("queued");
  });

  // Drizzle shares this pool and turns off its date serializers (server/analytics/server.ts).
  test("the package's Date parameters work on the pool Drizzle uses", async () => {
    await analytics.identify(alice.subject, { createdAt: new Date("2026-01-02T03:04:05.000Z") });
    const [user] = await db.client`select first_seen_at from analytics_users`;
    expect(new Date(user!.first_seen_at as string).toISOString()).toBe("2026-01-02T03:04:05.000Z");
    await expect(analytics.prune({ olderThanDays: 30 })).resolves.toEqual({ events: 0, sessions: 0 });
  });

  describe("the ingest route", () => {
    const post = (headers: Record<string, string> = {}) =>
      createAnalyticsRouteHandler(() => analytics)(
        new Request("http://localhost/api/analytics/e", {
          method: "POST",
          headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0", ...headers },
          body: JSON.stringify({
            sent_at: new Date().toISOString(),
            context: { platform: "web" },
            // A user id in the payload counts for nothing.
            user_id: "user_mallory",
            events: [
              {
                id: crypto.randomUUID(),
                name: "screen_viewed",
                ts: new Date().toISOString(),
                props: { screen: "tasks" },
              },
            ],
          }),
        }),
      );

    beforeEach(() => {
      resetAuthBootstrap();
      setTokenVerifier({
        async verify(token) {
          if (token !== "alice-token") throw new Error("bad token");
          return { userId: alice.subject, email: alice.email!, claims: {} };
        },
      });
    });
    afterEach(() => resetAuthBootstrap());

    test("stores a view as the token's user, and anonymously without one", async () => {
      expect((await post({ authorization: "Bearer alice-token" })).status).toBe(200);
      expect((await post()).status).toBe(200);
      const users = (await events()).map((event) => event.user_id);
      expect(users).toHaveLength(2);
      expect(users).toEqual(expect.arrayContaining([alice.subject, null]));
    });

    test("refuses a page on another site", async () => {
      expect((await post({ origin: "https://elsewhere.example" })).status).toBe(403);
      expect(await events()).toEqual([]);
    });

    test("the dashboard and the reports are closed, even to someone signed in", async () => {
      const handle = createAnalyticsRouteHandler(() => analytics);
      for (const path of ["", "/api/overview", "/api/events", "/go/newsletter"]) {
        const response = await handle(
          new Request(`http://localhost/api/analytics${path}`, { headers: { authorization: "Bearer alice-token" } }),
        );
        expect([path, response.status]).toEqual([path, 404]);
      }
    });
  });
});
