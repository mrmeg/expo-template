/**
 * @jest-environment node
 *
 * Every tasks handler, called through the runtime the app runs
 * (`createAppRuntime`: the real registry, `authorize`, `instrument`) against a
 * real Postgres. Needs TEMPLATE_TEST_DATABASE_URL (`bun run db:local`).
 */
import { asCaller, readJournal, readOutbox, refusalOf } from "@mrmeg/ops/testing";

import {
  addSampleTasks,
  completeTask,
  createTask,
  removeTask,
  reopenTask,
  tasksBoard,
} from "@/core/tasks/operations";
import { createAppRuntime, type AppRuntime } from "@/server/ops/runtime";
import { taskEvents } from "@/server/tasks/effects";
import { alice, bob, describeDb, key, openTestDb, type TestDb } from "@/test/db";

const quiet = { info() {}, warn() {}, error() {} };

describeDb("tasks operations", () => {
  let db: TestDb;
  let runtime: AppRuntime;
  let delivered: Record<string, unknown>[] = [];

  beforeAll(async () => {
    db = await openTestDb();
    runtime = createAppRuntime(db.adapter, { logger: quiet });
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });
  beforeEach(async () => {
    // Spy first: the previous test's in-process deliveries may still be running.
    jest.spyOn(taskEvents, "log").mockImplementation((_message, fields) => {
      delivered.push(fields);
    });
    await runtime.idle();
    await db.reset();
    delivered = [];
  });

  const as = (identity: typeof alice) => asCaller(runtime, identity);
  const add = (title: string, identity = alice) => as(identity).data(createTask, { title }, key());
  /** The outbox without the analytics events (server/analytics/__tests__/track.db.test.ts). */
  const completedOutbox = async () => (await readOutbox(runtime)).filter((row) => row.effect === "tasks.completed");
  const board = (identity = alice) => as(identity).data(tasksBoard, {});

  describe("tasks.board", () => {
    test("an empty board for someone with no tasks", async () => {
      expect(await board()).toEqual({ open: { count: 0, tasks: [] }, done: { count: 0, tasks: [] } });
    });

    test("splits open and done, counts every row, and lists at most `limit` per section", async () => {
      const first = await add("Water the plants");
      await add("Book the dentist");
      const third = await add("Renew passport");
      await as(alice).call(completeTask, { id: third.id });

      const full = await board();
      expect(full.open.count).toBe(2);
      expect(full.open.tasks.map((task) => task.title)).toEqual(["Water the plants", "Book the dentist"]);
      expect(full.done).toEqual({
        count: 1,
        tasks: [{ id: third.id, title: "Renew passport", doneAt: expect.any(String), canEdit: true, version: 2 }],
      });
      expect(new Date(full.done.tasks[0]!.doneAt!).toISOString()).toBe(full.done.tasks[0]!.doneAt);

      const capped = await as(alice).data(tasksBoard, { limit: 1 });
      expect(capped.open).toEqual({ count: 2, tasks: [{ id: first.id, title: "Water the plants", doneAt: null, canEdit: true, version: 1 }] });
    });

    test("is signed-in only", async () => {
      expect((await refusalOf(asCaller(runtime, null).call(tasksBoard, {}))).code).toBe("unauthenticated");
    });
  });

  describe("tasks.create", () => {
    test("adds an open task owned by the caller, trimmed", async () => {
      const task = await add("  Call mum  ");
      expect(task).toEqual({ id: expect.any(String), title: "Call mum", doneAt: null, canEdit: true, version: 1 });
      const [row] = await db.client`select owner_id, version from tasks where id = ${task.id}`;
      expect(row).toEqual({ owner_id: alice.subject, version: 1 });
    });

    test("needs an idempotency key, and a repeat of the key replays instead of adding twice", async () => {
      expect((await refusalOf(as(alice).call(createTask, { title: "No key" }))).code).toBe("invalid_input");
      const once = key();
      const first = await as(alice).call(createTask, { title: "Once" }, once);
      const again = await as(alice).call(createTask, { title: "Once" }, once);
      expect(again).toMatchObject({ status: "done", replayed: true });
      expect(again.status === "done" && again.data).toEqual(first.status === "done" && first.data);
      expect((await board()).open.count).toBe(1);
    });

    test("takes the id the app made, once: a second task under it is refused, whoever sends it", async () => {
      const id = crypto.randomUUID();
      expect((await as(alice).data(createTask, { id, title: "Made offline" }, key())).id).toBe(id);
      for (const identity of [alice, bob]) {
        expect((await refusalOf(as(identity).call(createTask, { id, title: "Again" }, key()))).code).toBe("task_exists");
      }
      expect((await board()).open.tasks.map((task) => task.title)).toEqual(["Made offline"]);
      expect((await board(bob)).open.count).toBe(0);
    });

    test("refuses a blank or over-long title before the handler runs", async () => {
      expect((await refusalOf(as(alice).call(createTask, { title: "   " }, key()))).code).toBe("invalid_input");
      expect((await refusalOf(as(alice).call(createTask, { title: "x".repeat(201) }, key()))).code).toBe("invalid_input");
      expect((await board()).open.count).toBe(0);
    });
  });

  describe("tasks.complete, tasks.reopen and undo", () => {
    test("complete moves the task to done and queues tasks.completed, delivered after commit", async () => {
      const task = await add("Pay rent");
      const outcome = await as(alice).call(completeTask, { id: task.id });
      expect(outcome).toMatchObject({ status: "done", data: { id: task.id, doneAt: expect.any(String) } });
      await runtime.idle();

      const outbox = await completedOutbox();
      expect(outbox).toHaveLength(1);
      expect(outbox[0]).toMatchObject({ effect: "tasks.completed", status: "delivered", input: { taskId: task.id, ownerId: alice.subject } });
      expect(delivered).toEqual([expect.objectContaining({ taskId: task.id, ownerId: alice.subject })]);
    });

    test("undo of complete runs tasks.reopen, and undo of reopen runs tasks.complete", async () => {
      const task = await add("Stretch");
      const completed = await as(alice).call(completeTask, { id: task.id });
      if (completed.status !== "done" || !completed.journalId) throw new Error("expected a journaled call");

      const undone = await as(alice).undo(completed.journalId);
      expect(undone).toMatchObject({ status: "done", data: { id: task.id, doneAt: null } });
      expect((await readJournal(runtime, completed.journalId))?.status).toBe("undone");
      expect((await board()).open.tasks.map((t) => t.id)).toEqual([task.id]);

      await as(alice).call(completeTask, { id: task.id });
      const reopened = await as(alice).call(reopenTask, { id: task.id });
      if (reopened.status !== "done" || !reopened.journalId) throw new Error("expected a journaled call");
      expect(reopened.data.doneAt).toBeNull();
      const redone = await as(alice).undo(reopened.journalId);
      expect(redone).toMatchObject({ status: "done", data: { id: task.id, doneAt: expect.any(String) } });
    });

    test("undo is refused once the task changed since", async () => {
      const task = await add("Read a chapter");
      const completed = await as(alice).call(completeTask, { id: task.id });
      if (completed.status !== "done" || !completed.journalId) throw new Error("expected a journaled call");
      await as(alice).call(reopenTask, { id: task.id });
      expect((await refusalOf(as(alice).undo(completed.journalId))).code).toBe("conflict");
    });

    test("completing a done task and reopening an open one change nothing (and queue nothing)", async () => {
      const task = await add("Already done");
      await as(alice).call(completeTask, { id: task.id });
      await runtime.idle();
      const [before] = await db.client`select version, done_at from tasks where id = ${task.id}`;

      const again = await as(alice).call(completeTask, { id: task.id });
      // Drizzle hands postgres.js's timestamps back as text.
      expect(again.status === "done" && again.data.doneAt).toBe(new Date(before!.done_at as string).toISOString());
      const [after] = await db.client`select version from tasks where id = ${task.id}`;
      expect(after!.version).toBe(before!.version);
      await runtime.idle();
      expect(await completedOutbox()).toHaveLength(1);

      const open = await add("Still open");
      const reopened = await as(alice).call(reopenTask, { id: open.id });
      expect(reopened.status === "done" && reopened.data.doneAt).toBeNull();
    });

    test("a change that rests on an older version is refused, and leaves the task alone", async () => {
      const task = await add("Buy milk");
      await as(alice).call(completeTask, { id: task.id, expectedVersion: 1 });
      await as(alice).call(reopenTask, { id: task.id, expectedVersion: 2 });
      const refusal = await refusalOf(as(alice).call(completeTask, { id: task.id, expectedVersion: 1 }));
      expect([refusal.code, refusal.message]).toEqual(["task_changed", "This task changed since you last saw it. Check it, then try again."]);
      const [row] = (await board()).open.tasks;
      expect(row).toMatchObject({ id: task.id, doneAt: null, version: 3 });
      expect((await as(alice).data(completeTask, { id: task.id, expectedVersion: 3 })).version).toBe(4);
    });

    test("a change that is already made is no conflict, whatever version it rests on", async () => {
      const task = await add("Feed the cat");
      await as(alice).call(completeTask, { id: task.id });
      expect(await as(alice).data(completeTask, { id: task.id, expectedVersion: 1 })).toMatchObject({ version: 2, doneAt: expect.any(String) });
    });

    test("a missing task is task_not_found, with its sentence", async () => {
      for (const definition of [completeTask, reopenTask] as const) {
        const refusal = await refusalOf(as(alice).call(definition, { id: crypto.randomUUID() }));
        expect([refusal.code, refusal.message]).toEqual(["task_not_found", "That task no longer exists. Refresh your list."]);
      }
    });
  });

  describe("tasks.remove", () => {
    test("deletes the caller's task from the app at once", async () => {
      const task = await add("Throw away");
      expect(await as(alice).data(removeTask, { id: task.id })).toEqual({ id: task.id, removed: true });
      expect((await board()).open.count).toBe(0);
      expect((await refusalOf(as(alice).call(removeTask, { id: task.id }))).code).toBe("task_not_found");
    });
  });

  describe("tasks.addSamples", () => {
    test("runs tasks.create three times, and a repeat of its key replays the same three", async () => {
      const titles = ["Plan the week", "Clear the inbox", "Take a walk"];
      const once = key("samples");
      const first = await as(alice).data(addSampleTasks, { titles }, once);
      expect(first.tasks.map((task) => task.title)).toEqual(titles);
      const again = await as(alice).call(addSampleTasks, { titles }, once);
      expect(again).toMatchObject({ status: "done", replayed: true });
      expect((await board()).open.count).toBe(3);

      const journal = await db.client`select operation, count(*)::int as n from ops_journal group by operation order by operation`;
      expect(journal).toEqual([
        { operation: "tasks.addSamples", n: 1 },
        { operation: "tasks.create", n: 3 },
      ]);
    });

    test("takes exactly three titles", async () => {
      expect((await refusalOf(as(alice).call(addSampleTasks, { titles: ["One"] }, key()))).code).toBe("invalid_input");
    });
  });

  describe("cross-user access", () => {
    test("nobody sees, completes, reopens, removes or undoes another person's task", async () => {
      const mine = await add("Alice's task");
      await add("Bob's task", bob);

      expect((await board(bob)).open.tasks.map((task) => task.title)).toEqual(["Bob's task"]);
      for (const definition of [completeTask, reopenTask, removeTask] as const) {
        expect((await refusalOf(as(bob).call(definition, { id: mine.id }))).code).toBe("task_not_found");
      }

      const completed = await as(alice).call(completeTask, { id: mine.id });
      if (completed.status !== "done" || !completed.journalId) throw new Error("expected a journaled call");
      // Someone else's journal row does not exist for them either.
      expect((await refusalOf(as(bob).undo(completed.journalId))).code).toBe("not_found");
      const [row] = await db.client`select done_at from tasks where id = ${mine.id}`;
      expect(row!.done_at).not.toBeNull();
      expect((await board()).done.count).toBe(1);
    });
  });
});
