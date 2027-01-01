/**
 * @jest-environment node
 */
import { eq } from "drizzle-orm";
import * as z from "zod";

import { defineOperation } from "@mrmeg/ops";
import type { Runtime } from "@mrmeg/ops/server";
import { asCaller, readJournal, refusalOf } from "@mrmeg/ops/testing";

import { checkout, createEvent } from "./app/core/events/definitions";
import type { Tx } from "./app/server/db/adapter";
import { eventPayments, events } from "./app/server/db/schema";
import { implement, type AppIdentity } from "./app/server/ops";
import { createAppRuntime } from "./app/server/registry";
import { payments } from "./app/server/services";
import { alice, bob, describeDb, inAnHour, key, openTestDb, type TestDb } from "./app/harness";

describeDb("actions", () => {
  let db: TestDb;
  let runtime: Runtime<Tx, AppIdentity>;

  beforeAll(async () => {
    db = await openTestDb();
    runtime = createAppRuntime(db.adapter, { logger: { info() {}, warn() {}, error() {} } });
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });
  beforeEach(async () => {
    await db.reset();
    payments.reset();
  });

  async function anEvent(capacity = 10) {
    return asCaller(runtime, bob).data(createEvent, { title: "Concert", startsAt: inAnHour(), capacity, priceCents: 1500 }, key());
  }

  async function seatsSold(id: string) {
    const [row] = await db.db.select({ sold: events.sold }).from(events).where(eq(events.id, id));
    return row!.sold;
  }

  describe("action: checkout", () => {
    test("charges outside the transaction, then records the payment with an operation", async () => {
      const event = await anEvent();
      const outcome = await asCaller(runtime, alice).call(checkout, { eventId: event.id, quantity: 2 }, key());
      expect(outcome).toMatchObject({ status: "done", replayed: false, data: { amountCents: 3000, quantity: 2, chargeId: "ch_1" } });
      expect(payments.charges()).toEqual([expect.objectContaining({ id: "ch_1", amountCents: 3000, customer: "alice", refunded: false })]);
      expect(await seatsSold(event.id)).toBe(2);
      expect((await readJournal(runtime, outcome.journalId!))?.status).toBe("done");
    });

    test("a repeat with the same key returns the stored result without charging again", async () => {
      const event = await anEvent();
      const k = key();
      const first = await asCaller(runtime, alice).call(checkout, { eventId: event.id, quantity: 1 }, k);
      const second = await asCaller(runtime, alice).call(checkout, { eventId: event.id, quantity: 1 }, k);
      expect(second).toEqual({ ...first, replayed: true } as typeof second);
      expect(payments.state.calls).toBe(1);
      expect(await seatsSold(event.id)).toBe(1);
    });

    test("a double tap while the first call is still charging is refused busy, and charges once", async () => {
      const event = await anEvent();
      const k = key();
      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      payments.state.onCharge = () => gate;
      const first = asCaller(runtime, alice).call(checkout, { eventId: event.id, quantity: 1 }, k);
      await new Promise((resolve) => setTimeout(resolve, 50));
      const second = await refusalOf(asCaller(runtime, alice).call(checkout, { eventId: event.id, quantity: 1 }, k));
      expect(second.code).toBe("busy");
      release();
      expect(await first).toMatchObject({ status: "done" });
      expect(payments.state.calls).toBe(1);
      expect(await asCaller(runtime, alice).call(checkout, { eventId: event.id, quantity: 1 }, k)).toMatchObject({ replayed: true });
    });

    test("a create action still needs a key", async () => {
      const event = await anEvent();
      expect((await refusalOf(asCaller(runtime, alice).call(checkout, { eventId: event.id, quantity: 1 }))).code).toBe("invalid_input");
    });

    test("sold out is refused before any charge", async () => {
      const event = await anEvent(1);
      const refusal = await refusalOf(asCaller(runtime, alice).call(checkout, { eventId: event.id, quantity: 2 }, key()));
      expect(refusal.code).toBe("sold_out");
      expect(refusal.message).toBe("There aren't enough seats left. Choose fewer tickets or another event.");
      expect(payments.state.calls).toBe(0);
    });

    test("a failed action can be retried with the same key once the cause is fixed", async () => {
      const event = await anEvent();
      const k = key();
      payments.state.declineAbove = 100;
      const declined = await refusalOf(asCaller(runtime, alice).call(checkout, { eventId: event.id, quantity: 1 }, k));
      expect(declined.code).toBe("payment_declined");
      payments.state.declineAbove = Number.POSITIVE_INFINITY;
      const retried = await asCaller(runtime, alice).call(checkout, { eventId: event.id, quantity: 1 }, k);
      expect(retried).toMatchObject({ status: "done", replayed: false });
      expect(await seatsSold(event.id)).toBe(1);
    });

    test("seats taken between the check and the record: the charge is refunded and the refusal is sold_out", async () => {
      const event = await anEvent(2);
      payments.state.onCharge = async () => {
        await db.client.unsafe(`update events set sold = 2 where id = $1`, [event.id]);
      };
      const refusal = await refusalOf(asCaller(runtime, alice).call(checkout, { eventId: event.id, quantity: 1 }, key()));
      expect(refusal.code).toBe("sold_out");
      expect(payments.charges()).toEqual([expect.objectContaining({ refunded: true })]);
      expect(await db.db.select().from(eventPayments)).toEqual([]);
    });

    test("its steps replay too: a crash after the record step does not record twice", async () => {
      // Simulate a crash after ctx.run committed: the journal row is left 'running' and stale.
      const event = await anEvent();
      const k = key();
      const lease = createAppRuntime(db.adapter, { logger: { info() {}, warn() {}, error() {} }, actionLeaseMs: 0 });
      await asCaller(lease, alice).call(checkout, { eventId: event.id, quantity: 1 }, k);
      await db.client.unsafe(`update ops_journal set status = 'running', result = null where operation = 'events.checkout'`);
      const again = await asCaller(lease, alice).call(checkout, { eventId: event.id, quantity: 1 }, k);
      expect(again).toMatchObject({ status: "done", replayed: false });
      expect(payments.charges()).toHaveLength(1); // the provider deduped on the same key
      expect(await seatsSold(event.id)).toBe(1); // the record step replayed from its derived key
      expect(await db.db.select().from(eventPayments)).toHaveLength(1);
    });
  });

  describe("an action with sensitive input", () => {
    const input = { sound: "a private recording", language: "en" };
    const ran: string[] = [];
    const logged: unknown[] = [];
    const log = (...entry: unknown[]) => void logged.push(entry);
    const hear = defineOperation({
      name: "probe.hear", title: "Hear", kind: "create", action: true, openWorld: true, access: "user", sensitiveInput: true,
      input: z.object({ sound: z.string(), language: z.string() }), output: z.object({ text: z.string() }),
    });
    let sensitive: Runtime<Tx, AppIdentity>;
    let fail = false;

    beforeAll(() => {
      sensitive = createAppRuntime(db.adapter, {
        logger: { info: log, warn: log, error: log },
        extraOperations: [implement(hear, async (given) => {
          ran.push(given.sound);
          if (fail) throw new Error(`could not read ${given.sound}`);
          return { text: "heard" };
        })],
      });
    });
    beforeEach(() => {
      ran.length = 0;
      logged.length = 0;
      fail = false;
    });
    afterAll(() => sensitive.idle());

    const stored = async () => JSON.stringify(await db.client.unsafe("select * from ops_journal"));

    test("the handler gets it and the journal a digest; a repeat is replayed, and the key is refused for anything else", async () => {
      const k = key();
      const first = await asCaller(sensitive, alice).call(hear, input, k);
      expect(ran).toEqual([input.sound]);
      expect((await readJournal(sensitive, first.journalId!))?.input).toEqual({ sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
      expect(await stored()).not.toContain(input.sound);
      expect(await asCaller(sensitive, alice).call(hear, input, k)).toMatchObject({ replayed: true, data: { text: "heard" } });
      expect(ran).toHaveLength(1);
      expect((await refusalOf(asCaller(sensitive, alice).call(hear, { ...input, language: "es" }, k))).code).toBe("conflict");
    });

    test("a handler that throws it leaves it in neither the journal nor the log, and can be tried again", async () => {
      const k = key();
      fail = true;
      await refusalOf(asCaller(sensitive, alice).call(hear, input, k));
      expect(logged).not.toHaveLength(0);
      expect(JSON.stringify(logged)).not.toContain(input.sound);
      expect(await stored()).not.toContain(input.sound);
      fail = false;
      expect(await asCaller(sensitive, alice).call(hear, input, k)).toMatchObject({ status: "done", replayed: false });
    });
  });
});
