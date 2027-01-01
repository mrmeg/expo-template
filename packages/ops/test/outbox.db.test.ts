/**
 * @jest-environment node
 */
import * as z from "zod";

import { defineOperation } from "@mrmeg/ops";
import { defineEffect, PermanentEffectError, type Runtime } from "@mrmeg/ops/server";
import { asCaller, readOutbox, refusalOf } from "@mrmeg/ops/testing";

import { cancelEvent, createEvent } from "./app/core/events/definitions";
import type { Tx } from "./app/server/db/adapter";
import { implement, type AppIdentity } from "./app/server/ops";
import { createAppRuntime } from "./app/server/registry";
import { notifier } from "./app/server/services";
import { alice, describeDb, inAnHour, key, openTestDb, type TestDb } from "./app/harness";

describeDb("outbox delivery", () => {
  const quiet = { info() {}, warn() {}, error() {} };

  // A test effect whose behavior each test sets.
  const probe = {
    deliveries: new Map<string, number>(),
    failuresLeft: 0,
    delayMs: 0,
    byInstance: { one: 0, two: 0 } as Record<string, number>,
    onDeliver: null as null | (() => void),
  };
  const record = defineEffect({
    name: "probe.record",
    input: z.object({ n: z.number(), instance: z.string().optional() }),
    maxAttempts: 3,
    handler: async (_input, meta) => {
      if (probe.delayMs) await new Promise((resolve) => setTimeout(resolve, probe.delayMs));
      if (probe.failuresLeft > 0) {
        probe.failuresLeft -= 1;
        throw new Error(`provider unavailable (attempt ${meta.attempt})`);
      }
      probe.deliveries.set(meta.id, (probe.deliveries.get(meta.id) ?? 0) + 1);
      probe.onDeliver?.();
    },
  });

  // An effect whose deliveries wait until the test releases them: a slow
  // delivery, or (never released before its lease runs out) a dead process.
  const held = { followUp: false, attempts: [] as number[], releases: [] as (() => void)[], entered: null as null | (() => void) };
  const nextEntry = () => new Promise<void>((resolve) => (held.entered = resolve));
  const releaseAll = () => {
    for (const release of held.releases.splice(0)) release();
  };
  const slow = defineEffect({
    name: "probe.slow",
    input: z.object({}),
    maxAttempts: 2,
    handler: async (_input, meta) => {
      held.attempts.push(meta.attempt);
      const released = new Promise<void>((resolve) => held.releases.push(resolve));
      held.entered?.();
      await released;
      if (held.followUp) meta.enqueue(record, { n: meta.attempt }, { delaySeconds: 5 });
    },
  });
  const enqueueSlow = defineOperation({
    name: "probe.enqueueSlow",
    title: "Queue a slow effect",
    kind: "update",
    openWorld: false,
    access: "public",
    input: z.object({}),
    output: z.object({ id: z.string() }),
  });
  const enqueueSlowHandler = implement(enqueueSlow, async (_input, ctx) => ({ id: ctx.effects.enqueue(slow, {}) }));

  // A call that waits for approval, for pruning's pending rows.
  const later = defineOperation({
    name: "probe.later",
    title: "Do it later",
    description: "Changes nothing once approved.",
    kind: "update",
    openWorld: false,
    access: "user",
    surfaces: ["assistant"],
    confirm: "outside-app",
    input: z.object({}),
    output: z.object({}),
  });
  const laterHandler = implement(later, async () => ({}));

  const enqueue = defineOperation({
    name: "probe.enqueue",
    title: "Queue effects",
    kind: "update",
    openWorld: false,
    access: "public",
    input: z.object({ count: z.number().int().min(1), refuse: z.boolean().default(false) }),
    output: z.object({ ids: z.array(z.string()) }),
    errors: { changed_mind: "Nothing was queued. Try again." },
  });
  const enqueueHandler = implement(enqueue, async (input, ctx) => {
    const ids = Array.from({ length: input.count }, (_, n) => ctx.effects.enqueue(record, { n }));
    if (input.refuse) throw ctx.refuse("changed_mind");
    return { ids };
  });

  let db: TestDb;
  let runtime: Runtime<Tx, AppIdentity>;

  beforeAll(async () => {
    db = await openTestDb({ max: 8 });
    runtime = createAppRuntime(db.adapter, { logger: quiet, extraOperations: [enqueueHandler], extraEffects: [record] });
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });
  beforeEach(async () => {
    await db.reset();
    notifier.reset();
    probe.deliveries.clear();
    probe.failuresLeft = 0;
    probe.delayMs = 0;
    probe.onDeliver = null;
    held.followUp = false;
    held.attempts = [];
    held.entered = null;
  });
  afterEach(() => releaseAll());

  describe("outbox", () => {
    test("an effect queued in a handler is delivered once, right after commit", async () => {
      const app = asCaller(runtime, alice);
      const event = await app.data(createEvent, { title: "Picnic", startsAt: inAnHour(), capacity: 5, priceCents: 0 }, key());
      await app.call(cancelEvent, { id: event.id, reason: "storm" });
      await runtime.idle();
      const [row] = await readOutbox(runtime);
      expect(row).toMatchObject({ effect: "events.notifyAttendees", status: "delivered", attempts: 1, input: { eventId: event.id, reason: "storm" } });
      // The provider saw the outbox row id as its idempotency key.
      expect([...notifier.sent.keys()]).toEqual([row!.id]);
      // A later sweep finds nothing left to send.
      expect(await runtime.sweep()).toEqual({ delivered: 0, retried: 0, dead: 0 });
      expect(notifier.state.calls).toBe(1);
    });

    test("nothing is queued or delivered when the transaction rolls back", async () => {
      const refusal = await refusalOf(asCaller(runtime, null).call(enqueue, { count: 2, refuse: true }));
      expect(refusal.code).toBe("changed_mind");
      await runtime.idle();
      expect(await readOutbox(runtime)).toEqual([]);
      expect(await runtime.sweep()).toEqual({ delivered: 0, retried: 0, dead: 0 });
      expect(probe.deliveries.size).toBe(0);
    });

    test("a failing delivery is retried with backoff, then marked dead", async () => {
      let now = Date.now();
      const clocked = createAppRuntime(db.adapter, {
        logger: quiet,
        extraOperations: [enqueueHandler],
        extraEffects: [record],
        now: () => new Date(now),
        outbox: { deliverAfterCommit: false, backoffMs: (attempt) => attempt * 60_000 },
      });
      probe.failuresLeft = 99;
      await asCaller(clocked, null).call(enqueue, { count: 1 });

      expect(await clocked.sweep()).toEqual({ delivered: 0, retried: 1, dead: 0 });
      // Not due again until its backoff has passed.
      expect(await clocked.sweep()).toEqual({ delivered: 0, retried: 0, dead: 0 });
      now += 60_000;
      expect(await clocked.sweep()).toEqual({ delivered: 0, retried: 1, dead: 0 });
      now += 120_000;
      expect(await clocked.sweep()).toEqual({ delivered: 0, retried: 0, dead: 1 });
      const [row] = await readOutbox(clocked);
      expect(row).toMatchObject({ status: "dead", attempts: 3, lastError: "provider unavailable (attempt 3)" });
      now += 3_600_000;
      expect(await clocked.sweep()).toEqual({ delivered: 0, retried: 0, dead: 0 });
    });

    test("a delivery that fails once succeeds on the next sweep", async () => {
      const manual = createAppRuntime(db.adapter, {
        logger: quiet,
        extraOperations: [enqueueHandler],
        extraEffects: [record],
        outbox: { deliverAfterCommit: true, backoffMs: () => 0 },
      });
      probe.failuresLeft = 1;
      await asCaller(manual, null).call(enqueue, { count: 1 });
      await manual.idle();
      expect((await readOutbox(manual))[0]).toMatchObject({ status: "queued", attempts: 1 });
      expect(await manual.sweep()).toEqual({ delivered: 1, retried: 0, dead: 0 });
      expect((await readOutbox(manual))[0]).toMatchObject({ status: "delivered", attempts: 2, lastError: null });
    });

    test("what an in-process delivery queues goes out at once, and a delayed one waits", async () => {
      const fanOut = defineEffect({
        name: "probe.fanOut",
        input: z.object({}),
        handler: async (_input, meta) => {
          meta.enqueue(record, { n: 1 });
          meta.enqueue(record, { n: 2 }, { delaySeconds: 60 });
        },
      });
      const start = implement(enqueue, async (_input, ctx) => ({ ids: [ctx.effects.enqueue(fanOut, {})] }));
      const rt = createAppRuntime(db.adapter, { logger: quiet, extraOperations: [start], extraEffects: [fanOut, record] });
      await asCaller(rt, null).call(enqueue, { count: 1 });
      await rt.idle();
      const rows = (await readOutbox(rt)).filter((row) => row.effect === "probe.record");
      expect(rows.map((row) => [(row.input as { n: number }).n, row.status]).sort()).toEqual([[1, "delivered"], [2, "queued"]]);
    });

    test("delays operation effects and discards follow-ups on failure", async () => {
      let now = Date.now();
      const parent = defineEffect({
        name: "probe.parent",
        input: z.object({}),
        handler: async (_input, meta) => {
          for (const delaySeconds of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
            expect(() => meta.enqueue(record, { n: 1 }, { delaySeconds })).toThrow(RangeError);
          }
          meta.enqueue(record, { n: 1 });
          if (meta.attempt === 1) throw new Error("try again");
          throw new PermanentEffectError("cannot deliver");
        },
      });
      const delayed = implement(enqueue, async (input, ctx) => {
        expect(() => ctx.effects.enqueue(parent, {}, { delaySeconds: -1 })).toThrow(RangeError);
        return { ids: [ctx.effects.enqueue(parent, {}, { delaySeconds: input.count })] };
      });
      const rt = createAppRuntime(db.adapter, {
        logger: quiet,
        now: () => new Date(now),
        extraOperations: [delayed],
        extraEffects: [parent, record],
        outbox: { backoffMs: () => 0 },
      });
      await asCaller(rt, null).call(enqueue, { count: 2 });
      await rt.idle();
      expect((await readOutbox(rt))[0]).toMatchObject({ attempts: 0, nextAttemptAt: now + 2_000 });
      now += 2_000;
      expect(await rt.sweep({ limit: 1 })).toEqual({ delivered: 0, retried: 1, dead: 0 });
      expect(await rt.sweep()).toEqual({ delivered: 0, retried: 0, dead: 1 });
      expect(await readOutbox(rt)).toEqual([
        expect.objectContaining({ effect: parent.name, status: "dead", attempts: 2, lastError: "cannot deliver" }),
      ]);
    });

    test("two instances sweeping at once never deliver the same row", async () => {
      const second = db.instance(4);
      const options = { logger: quiet, extraOperations: [enqueueHandler], extraEffects: [record], outbox: { deliverAfterCommit: false } };
      const one = createAppRuntime(db.adapter, options);
      const two = createAppRuntime(second.adapter, options);
      await asCaller(one, null).call(enqueue, { count: 20 });
      probe.delayMs = 15;

      const [a, b] = await Promise.all([one.sweep(), two.sweep()]);
      expect(a.delivered + b.delivered).toBe(20);
      expect(a.delivered).toBeGreaterThan(0);
      expect(b.delivered).toBeGreaterThan(0);
      expect(probe.deliveries.size).toBe(20);
      expect([...probe.deliveries.values()].every((n) => n === 1)).toBe(true);
      expect((await readOutbox(one)).every((row) => row.status === "delivered" && row.attempts === 1)).toBe(true);
    });
  });
  describe("leases", () => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const LEASE_EXPIRED = "the delivery did not finish before its lease ran out";
    let now = Date.now();
    const clocked = (adapter: TestDb["adapter"], extra: Partial<Parameters<typeof createAppRuntime>[1]> = {}) =>
      createAppRuntime(adapter, {
        logger: quiet,
        extraOperations: [enqueueHandler, enqueueSlowHandler, laterHandler],
        extraEffects: [record, slow],
        now: () => new Date(now),
        outbox: { deliverAfterCommit: false, leaseMs: 60_000, backoffMs: () => 0 },
        ...extra,
      });
    const empty = { delivered: 0, retried: 0, dead: 0 };
    beforeEach(() => {
      now = Date.now();
    });

    test("two sweeps never run one row concurrently within a lease", async () => {
      const one = clocked(db.adapter);
      const two = clocked(db.instance(2).adapter);
      await asCaller(one, null).call(enqueueSlow, {});

      const entered = nextEntry();
      const first = one.sweep();
      await entered;
      expect(await two.sweep()).toEqual(empty);
      now += 59_000;
      expect(await two.sweep()).toEqual(empty);
      expect(held.attempts).toEqual([1]);

      releaseAll();
      expect(await first).toEqual({ delivered: 1, retried: 0, dead: 0 });
      expect((await readOutbox(one))[0]).toMatchObject({ status: "delivered", attempts: 1, claimedUntil: null });
    });

    test("an expired lease is redelivered, and the late delivery cannot settle the row", async () => {
      const one = clocked(db.adapter);
      const two = clocked(db.instance(2).adapter);
      await asCaller(one, null).call(enqueueSlow, {});

      held.followUp = true;
      let entered = nextEntry();
      const stalled = one.sweep();
      await entered;
      now += 60_001;
      entered = nextEntry();
      const second = two.sweep();
      await entered;
      expect(held.attempts).toEqual([1, 2]);
      expect((await readOutbox(one))[0]).toMatchObject({ status: "queued", attempts: 2, lastError: LEASE_EXPIRED, claimedUntil: now + 60_000 });

      // The first delivery finishes late: its claim is gone, so it changes nothing.
      held.releases.shift()!();
      expect(await stalled).toEqual(empty);
      expect((await readOutbox(one))[0]).toMatchObject({ status: "queued", attempts: 2 });

      releaseAll();
      expect(await second).toEqual({ delivered: 1, retried: 0, dead: 0 });
      expect((await readOutbox(one))[0]).toMatchObject({ status: "delivered", attempts: 2, claimedUntil: null });
      expect((await readOutbox(one)).filter((row) => row.effect === record.name)).toEqual([
        expect.objectContaining({ input: { n: 2 }, status: "queued", nextAttemptAt: now + 5_000 }),
      ]);
      expect(await one.sweep()).toEqual(empty);
      now += 5_000;
      expect(await one.sweep()).toEqual({ delivered: 1, retried: 0, dead: 0 });
    });

    test("a crashed delivery still counts its attempt and reaches dead", async () => {
      const one = clocked(db.adapter);
      const two = clocked(db.instance(2).adapter);
      await asCaller(one, null).call(enqueueSlow, {});

      // Two deliveries that never settle, as if each process died mid-delivery.
      let entered = nextEntry();
      const crashed = [one.sweep()];
      await entered;
      now += 60_001;
      entered = nextEntry();
      crashed.push(two.sweep());
      await entered;
      now += 60_001;

      // probe.slow allows two attempts: both are used, so the next claim marks the row dead without running it.
      expect(await one.sweep()).toEqual({ delivered: 0, retried: 0, dead: 1 });
      expect(held.attempts).toEqual([1, 2]);
      expect((await readOutbox(one))[0]).toMatchObject({ status: "dead", attempts: 2, lastError: LEASE_EXPIRED, claimedUntil: null });

      releaseAll();
      expect(await Promise.all(crashed)).toEqual([empty, empty]);
      expect((await readOutbox(one))[0]).toMatchObject({ status: "dead", attempts: 2 });
      now += 60_001;
      expect(await one.sweep()).toEqual(empty);
    });

    test("the effect runs holding no transaction and no connection", async () => {
      // One connection: if a delivery kept it, the call below could not run until the delivery ended.
      const narrow = clocked(db.instance(1).adapter);
      await asCaller(narrow, null).call(enqueueSlow, {});
      const entered = nextEntry();
      const delivery = narrow.sweep();
      await entered;
      const during = asCaller(narrow, null).data(enqueue, { count: 1 });
      const answer = await Promise.race([during, new Promise((resolve) => setTimeout(() => resolve("blocked"), 5_000))]);
      expect(answer).toMatchObject({ ids: [expect.any(String)] });
      releaseAll();
      expect(await delivery).toMatchObject({ delivered: 2 });
    });

    test("prune removes only what is past its period", async () => {
      const t0 = now;
      const at = (days: number) => (now = t0 + days * DAY_MS);
      const rt = clocked(db.adapter, { pendingTtlMs: 60 * DAY_MS });
      const caller = asCaller(rt, null);
      const deliver = async (fail: boolean) => {
        probe.failuresLeft = fail ? 99 : 0;
        await caller.call(enqueue, { count: 1 });
        await rt.sweep();
        probe.failuresLeft = 0;
      };

      at(0);
      await deliver(false); // delivered at day 0
      await deliver(true); // dead, created at day 0
      await asCaller(rt, alice, { surface: "assistant" }).call(later, {}); // waits for approval until day 60
      at(5);
      await deliver(true); // dead, created at day 5
      at(25);
      await deliver(false); // delivered at day 25
      const outbox = (await readOutbox(rt)).map((row) => row.status);
      expect(outbox.sort()).toEqual(["dead", "dead", "delivered", "delivered"]);

      at(31);
      // A longer journal period keeps day-0 journal rows; the outbox periods are the defaults.
      const longer = clocked(db.adapter, { retention: { journalMs: 60 * DAY_MS } });
      expect(await longer.prune()).toEqual({ journal: 0, delivered: 1, dead: 1 });
      expect(await rt.prune()).toEqual({ journal: 2, delivered: 0, dead: 0 });
      expect(await rt.prune()).toEqual({ journal: 0, delivered: 0, dead: 0 });

      const journal = await db.client.unsafe(
        `select operation, status, (extract(epoch from created_at) * 1000)::float8 as at from ops_journal order by created_at`,
      );
      expect(journal.map((row) => [row.operation, row.status, Math.round((Number(row.at) - t0) / DAY_MS)])).toEqual([
        ["probe.later", "pending", 0],
        ["probe.enqueue", "done", 5],
        ["probe.enqueue", "done", 25],
      ]);
      expect((await readOutbox(rt)).map((row) => [row.status, Math.round(((row.deliveredAt ?? row.nextAttemptAt) - t0) / DAY_MS)])).toEqual([
        ["dead", 5],
        ["delivered", 25],
      ]);
    });

    test("start() sweeps on its timer until stop()", async () => {
      const timed = createAppRuntime(db.adapter, {
        logger: quiet,
        extraOperations: [enqueueHandler],
        extraEffects: [record],
        outbox: { deliverAfterCommit: false },
      });
      await asCaller(timed, null).call(enqueue, { count: 1 });
      const delivered = new Promise<void>((resolve) => (probe.onDeliver = resolve));
      timed.start({ sweepEveryMs: 20, pruneEveryMs: 20 });
      await Promise.race([delivered, new Promise((_, reject) => setTimeout(() => reject(new Error("the timer never swept")), 5_000))]);
      await timed.stop();
      expect((await readOutbox(timed))[0]).toMatchObject({ status: "delivered", attempts: 1 });
    });
  });
});
