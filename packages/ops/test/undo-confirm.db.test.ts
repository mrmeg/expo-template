/**
 * @jest-environment node
 */
import { eq } from "drizzle-orm";
import * as z from "zod";

import { defineOperation } from "@mrmeg/ops";

import type { Runtime } from "@mrmeg/ops/server";
import { asCaller, readJournal, readOutbox, refusalOf } from "@mrmeg/ops/testing";

import { cancelEvent, createEvent, updateEvent } from "./app/core/events/definitions";
import type { Tx } from "./app/server/db/adapter";
import { events } from "./app/server/db/schema";
import { implement, type AppIdentity } from "./app/server/ops";
import { createAppRuntime } from "./app/server/registry";
import { notifier } from "./app/server/services";
import { alice, bob, describeDb, inAnHour, key, openTestDb, type TestDb } from "./app/harness";

describeDb("undo and confirmation", () => {
  // A confirm operation that loses every serialization conflict while `flaky.conflict` is set.
  const flaky = { conflict: true };
  const flakyOp = defineOperation({
    name: "probe.flaky",
    title: "Flaky change",
    description: "Changes nothing; conflicts while told to.",
    kind: "update",
    openWorld: false,
    access: "user",
    surfaces: ["assistant"],
    confirm: "outside-app",
    input: z.object({}),
    output: z.object({ ok: z.boolean() }),
  });

  let runtime: Runtime<Tx, AppIdentity>;
  let db: TestDb;

  beforeAll(async () => {
    db = await openTestDb();
    runtime = createAppRuntime(db.adapter, {
      logger: { info() {}, warn() {}, error() {} },
      retry: { maxAttempts: 2, sleep: async () => {} },
      extraOperations: [
        implement(flakyOp, async () => {
          if (flaky.conflict) throw Object.assign(new Error("could not serialize access"), { code: "40001" });
          return { ok: true };
        }),
      ],
    });
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });
  beforeEach(async () => {
    await db.reset();
    notifier.reset();
  });

  const app = () => asCaller(runtime, alice);
  const assistant = () => asCaller(runtime, alice, { surface: "assistant", connectionId: "claude-1" });

  async function anEvent(title = "Picnic") {
    return app().data(createEvent, { title, startsAt: inAnHour(), capacity: 10, priceCents: 0 }, key());
  }

  async function titleOf(id: string) {
    const [row] = await db.db.select({ title: events.title, version: events.version, status: events.status }).from(events).where(eq(events.id, id));
    return row!;
  }

  describe("undo", () => {
    test("undo runs the stored inverse while the guard holds", async () => {
      const event = await anEvent("Picnic");
      const updated = await app().call(updateEvent, { id: event.id, title: "Barbecue" });
      if (updated.status !== "done") throw new Error("expected done");
      expect(await titleOf(event.id)).toMatchObject({ title: "Barbecue", version: 2 });

      const stored = await readJournal(runtime, updated.journalId!);
      expect(stored?.inverse).toMatchObject({ operation: "events.update", guard: { resource: "events", id: event.id, version: 2 } });

      const undone = await app().undo(updated.journalId!);
      expect(undone.status).toBe("done");
      expect((undone as { data: { title: string } }).data.title).toBe("Picnic");
      expect(await titleOf(event.id)).toMatchObject({ title: "Picnic", version: 3 });
      expect((await readJournal(runtime, updated.journalId!))?.status).toBe("undone");

      // Undone once is undone for good.
      expect((await refusalOf(app().undo(updated.journalId!))).code).toBe("conflict");
    });

    test("undo is refused once the row has changed since", async () => {
      const event = await anEvent("Picnic");
      const first = await app().call(updateEvent, { id: event.id, title: "Barbecue" });
      await app().call(updateEvent, { id: event.id, capacity: 20 });
      const refusal = await refusalOf(app().undo(first.journalId!));
      expect(refusal.code).toBe("conflict");
      expect(refusal.details).toMatchObject({ reason: "changed_since", expected: 2, current: 3 });
      expect(refusal.message).toContain("can't be undone");
      expect(await titleOf(event.id)).toMatchObject({ title: "Barbecue", version: 3 });
    });

    test("someone else's call cannot be undone (or seen)", async () => {
      const event = await anEvent();
      const updated = await app().call(updateEvent, { id: event.id, title: "Mine" });
      expect((await refusalOf(asCaller(runtime, bob).undo(updated.journalId!))).code).toBe("not_found");
    });

    test("the undo of an undo is itself undoable", async () => {
      const event = await anEvent("One");
      const updated = await app().call(updateEvent, { id: event.id, title: "Two" });
      const undone = await app().undo(updated.journalId!);
      await app().undo(undone.journalId!);
      expect((await titleOf(event.id)).title).toBe("Two");
    });
  });

  describe("confirmation outside the app", () => {
    test("a call from the assistant waits; the app approves it and it runs with the stored input", async () => {
      const event = await anEvent();
      const k = key();
      const asked = await assistant().call(cancelEvent, { id: event.id, reason: "rain" }, k);
      expect(asked).toEqual({ status: "awaiting_confirmation", journalId: expect.any(String), message: expect.any(String) });
      if (asked.status !== "awaiting_confirmation") throw new Error("expected a pending call");
      expect((await titleOf(event.id)).status).toBe("scheduled");
      expect(await readOutbox(runtime)).toEqual([]);

      const pending = await app().pending();
      expect(pending).toEqual([
        expect.objectContaining({ journalId: asked.journalId, operation: "events.cancel", title: "Cancel an event", surface: "assistant", input: { id: event.id, reason: "rain" } }),
      ]);

      // Asked again with its key: still the same pending call, not a second one.
      expect(await assistant().call(cancelEvent, { id: event.id, reason: "rain" }, k)).toEqual(asked);

      // The assistant cannot approve its own request.
      expect((await refusalOf(assistant().approve(asked.journalId))).code).toBe("forbidden");
      // Nor can another user.
      expect((await refusalOf(asCaller(runtime, bob).approve(asked.journalId))).code).toBe("not_found");

      const approved = await app().approve(asked.journalId);
      expect(approved).toMatchObject({ status: "done", journalId: asked.journalId, data: { status: "cancelled" } });
      expect((await titleOf(event.id)).status).toBe("cancelled");
      await runtime.idle();
      expect([...notifier.sent.values()]).toEqual([{ eventId: event.id, reason: "rain" }]);
      expect(await app().pending()).toEqual([]);

      // A repeat of the original request now replays the approved result.
      expect(await assistant().call(cancelEvent, { id: event.id, reason: "rain" }, k)).toMatchObject({ status: "done", replayed: true });
      expect((await refusalOf(app().approve(asked.journalId))).code).toBe("conflict");
    });

    test("from the app it runs at once", async () => {
      const event = await anEvent();
      expect(await app().call(cancelEvent, { id: event.id })).toMatchObject({ status: "done", data: { status: "cancelled" } });
    });

    test("a declined call never runs", async () => {
      const event = await anEvent();
      const asked = await assistant().call(cancelEvent, { id: event.id });
      await app().decline(asked.journalId!);
      expect((await readJournal(runtime, asked.journalId!))?.status).toBe("declined");
      expect((await refusalOf(app().approve(asked.journalId!))).code).toBe("conflict");
      expect((await titleOf(event.id)).status).toBe("scheduled");
    });

    test("an approval that fails for a transient reason stays pending and can be approved again", async () => {
      flaky.conflict = true;
      const asked = await assistant().call(flakyOp, {});
      expect((await refusalOf(app().approve(asked.journalId!))).code).toBe("busy");
      expect((await readJournal(runtime, asked.journalId!))?.status).toBe("pending");
      flaky.conflict = false;
      expect(await app().approve(asked.journalId!)).toMatchObject({ status: "done", data: { ok: true } });
    });

    test("an approval the handler refuses leaves the pending list with the refusal", async () => {
      const event = await anEvent();
      const asked = await assistant().call(cancelEvent, { id: event.id });
      await app().call(cancelEvent, { id: event.id });
      const refusal = await refusalOf(app().approve(asked.journalId!));
      expect(refusal.code).toBe("already_cancelled");
      expect(await readJournal(runtime, asked.journalId!)).toMatchObject({ status: "failed", error: { code: "already_cancelled" } });
      expect(await app().pending()).toEqual([]);
    });
  });
});
