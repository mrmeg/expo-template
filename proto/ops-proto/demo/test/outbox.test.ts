import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import * as z from "zod";

import { defineOperation } from "@mrmeg/ops";
import { defineEffect, type Runtime } from "@mrmeg/ops/server";
import { asCaller, readOutbox, refusalOf } from "@mrmeg/ops/testing";

import { cancelEvent, createEvent } from "../core/events/contracts.ts";
import type { Tx } from "../server/db/adapter.ts";
import { implement, type AppIdentity } from "../server/ops.ts";
import { createAppRuntime } from "../server/registry.ts";
import { notifier } from "../server/services.ts";
import { alice, inAnHour, key, openTestDb, type TestDb } from "./harness.ts";

const quiet = { info() {}, warn() {}, error() {} };

// A test effect whose behavior each test sets.
const probe = {
  deliveries: new Map<string, number>(),
  failuresLeft: 0,
  delayMs: 0,
  byInstance: { one: 0, two: 0 } as Record<string, number>,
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
  },
});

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
});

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
