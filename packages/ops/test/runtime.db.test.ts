/**
 * @jest-environment node
 */
import { count, eq, sql } from "drizzle-orm";
import * as z from "zod";

import { OpError, defineOperation } from "@mrmeg/ops";
import type { Runtime } from "@mrmeg/ops/server";
import { asCaller, memoryLogger, readJournal, refusalOf } from "@mrmeg/ops/testing";

import { createEvent, getEvent, listEvents } from "./app/core/events/definitions";
import type { Tx } from "./app/server/db/adapter";
import { events } from "./app/server/db/schema";
import { implement, type AppIdentity } from "./app/server/ops";
import { createAppRuntime } from "./app/server/registry";
import { alice, describeDb, inAnHour, key, openTestDb, type TestDb } from "./app/harness";

describeDb("runtime", () => {
  const setting = z.object({ isolation: z.string(), readOnly: z.string() });
  const probeRead = defineOperation({ name: "probe.read", title: "Probe a read", kind: "read", openWorld: false, access: "public", input: z.object({}), output: setting });
  const probeWrite = defineOperation({ name: "probe.write", title: "Probe a write", kind: "update", openWorld: false, access: "public", input: z.object({}), output: setting });

  async function currentSettings(db: Tx) {
    const [row] = await db.execute(
      sql`select current_setting('transaction_isolation') as isolation, current_setting('transaction_read_only') as "readOnly"`,
    );
    return row as { isolation: string; readOnly: string };
  }

  // Write skew: each call reads the other's row, then inserts its own. Run
  // together under SERIALIZABLE, Postgres must abort one of them (40001).
  const skew = defineOperation({
    name: "probe.skew",
    title: "Write skew",
    kind: "update",
    openWorld: false,
    access: "public",
    input: z.object({ me: z.enum(["a", "b"]) }),
    output: z.object({ attempts: z.number() }),
  });
  const skewState = { invocations: { a: 0, b: 0 }, arrivals: 0, release: () => {}, gate: Promise.resolve() };

  const alwaysConflicts = defineOperation({ name: "probe.conflict", title: "Always conflicts", kind: "update", openWorld: false, access: "public", input: z.object({}), output: z.object({}) });
  let conflictCalls = 0;

  const nested = defineOperation({ name: "probe.nested", title: "Nests a call", kind: "update", openWorld: false, access: "user", input: z.object({ propagate: z.boolean() }), output: z.object({ caught: z.string() }) });
  const badOutput = defineOperation({ name: "probe.badOutput", title: "Returns the wrong shape", kind: "create", openWorld: false, access: "user", input: z.object({}), output: z.object({ id: z.string() }) });
  const undeclared = defineOperation({ name: "probe.undeclared", title: "Refuses with an undeclared code", kind: "update", openWorld: false, access: "user", input: z.object({}), output: z.object({}) });

  let runtime: Runtime<Tx, AppIdentity>;
  let db: TestDb;
  const log = memoryLogger();

  beforeAll(async () => {
    db = await openTestDb();
    runtime = createAppRuntime(db.adapter, {
      logger: log,
      retry: { sleep: async () => {} },
      extraOperations: [
        implement(probeRead, async (_input, ctx) => currentSettings(ctx.db)),
        implement(probeWrite, async (_input, ctx) => currentSettings(ctx.db)),
        implement(skew, async (input, ctx) => {
          skewState.invocations[input.me] += 1;
          const attempt = skewState.invocations[input.me];
          await ctx.db.select({ n: count() }).from(events).where(eq(events.title, input.me === "a" ? "skew-b" : "skew-a"));
          if (attempt === 1) {
            skewState.arrivals += 1;
            if (skewState.arrivals === 2) skewState.release();
            await skewState.gate;
          }
          await ctx.db.insert(events).values({ ownerId: "skew", title: `skew-${input.me}`, startsAt: new Date(), capacity: 1, priceCents: 0 });
          return { attempts: attempt };
        }),
        implement(alwaysConflicts, async () => {
          conflictCalls += 1;
          throw Object.assign(new Error("could not serialize access due to read/write dependencies"), { code: "40001" });
        }),
        implement(nested, async (input, ctx) => {
          if (input.propagate) await runtime.call(getEvent, { id: crypto.randomUUID() }, { identity: ctx.identity });
          try {
            await runtime.call(listEvents, { limit: 1 }, { identity: null });
            return { caught: "nothing" };
          } catch (error) {
            return { caught: (error as Error).message };
          }
        }),
        implement(badOutput, async () => ({ id: 42 }) as unknown as { id: string }),
        implement(undeclared, async () => {
          throw new OpError("made_up_code");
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
    log.entries.length = 0;
  });

  const app = () => asCaller(runtime, alice);
  const newEvent = (over: Partial<z.input<typeof createEvent.input>> = {}) => ({
    title: "Picnic",
    startsAt: inAnHour(),
    capacity: 10,
    priceCents: 1500,
    ...over,
  });

  describe("transaction modes", () => {
    test("a read runs in a REPEATABLE READ READ ONLY snapshot", async () => {
      expect(await asCaller(runtime, null).data(probeRead, {})).toEqual({ isolation: "repeatable read", readOnly: "on" });
    });

    test("a write runs SERIALIZABLE and read-write", async () => {
      expect(await asCaller(runtime, null).data(probeWrite, {})).toEqual({ isolation: "serializable", readOnly: "off" });
    });

    test("a real serialization failure is retried from scratch and both calls commit", async () => {
      skewState.invocations = { a: 0, b: 0 };
      skewState.arrivals = 0;
      skewState.gate = new Promise<void>((resolve) => (skewState.release = resolve));
      const caller = asCaller(runtime, null);
      const [a, b] = await Promise.all([caller.data(skew, { me: "a" }), caller.data(skew, { me: "b" })]);
      // Exactly one of them lost the first round and ran again.
      expect(skewState.invocations.a + skewState.invocations.b).toBe(3);
      expect([a.attempts, b.attempts].sort()).toEqual([1, 2]);
      const rows = await db.db.select({ title: events.title }).from(events).where(eq(events.ownerId, "skew"));
      expect(rows.map((row) => row.title).sort()).toEqual(["skew-a", "skew-b"]);
      expect(log.entries.some((entry) => entry.message === "retrying after a conflict" && entry.fields.code === "40001")).toBe(true);
    });

    test("a conflict on every attempt ends in the refusal busy", async () => {
      conflictCalls = 0;
      const refusal = await refusalOf(asCaller(runtime, null).call(alwaysConflicts, {}));
      expect(refusal.code).toBe("busy");
      expect(conflictCalls).toBe(5);
    });
  });

  describe("nested operations", () => {
    test("a handler that runs another operation is stopped", async () => {
      const result = await app().data(nested, { propagate: false });
      expect(result.caught).toContain("Nested operation: a handler called runtime.call");
    });

    test("left uncaught, it is an internal refusal with the detail only in the log", async () => {
      const refusal = await refusalOf(app().call(nested, { propagate: true }));
      expect(refusal.code).toBe("internal");
      expect(Object.keys(refusal.details as object)).toEqual(["reference"]);
      const entry = log.entries.find((e) => e.message === "operation failed");
      expect(String(entry?.fields.message)).toContain("Nested operation");
      expect(entry?.fields.reference).toBe((refusal.details as { reference: string }).reference);
    });
  });

  describe("idempotency", () => {
    test("a create needs a key", async () => {
      const refusal = await refusalOf(app().call(createEvent, newEvent()));
      expect(refusal.code).toBe("invalid_input");
      expect(refusal.message).toContain("Idempotency-Key");
    });

    test("repeating a create with its key returns the stored result without running the handler", async () => {
      const k = key();
      const input = newEvent();
      const first = await app().call(createEvent, input, k);
      const second = await app().call(createEvent, input, k);
      expect(first.status).toBe("done");
      expect(second).toEqual({ ...first, replayed: true } as typeof second);
      const [{ n }] = (await db.db.select({ n: count() }).from(events)) as [{ n: number }];
      expect(n).toBe(1);
    });

    test("a double tap (two concurrent calls with one key) runs once; the other replays", async () => {
      const k = key();
      const input = newEvent();
      const outcomes = await Promise.all([app().call(createEvent, input, k), app().call(createEvent, input, k), app().call(createEvent, input, k)]);
      const ids = new Set(outcomes.map((outcome) => (outcome.status === "done" ? outcome.data.id : null)));
      expect(ids.size).toBe(1);
      expect(outcomes.filter((outcome) => outcome.status === "done" && !outcome.replayed)).toHaveLength(1);
      const [{ n }] = (await db.db.select({ n: count() }).from(events)) as [{ n: number }];
      expect(n).toBe(1);
    });

    test("the same key with different input is a conflict", async () => {
      const k = key();
      const input = newEvent();
      await app().call(createEvent, input, k);
      const refusal = await refusalOf(app().call(createEvent, { ...input, title: "Other" }, k));
      expect(refusal.code).toBe("conflict");
    });

    test("keys are scoped to the caller", async () => {
      const k = key();
      const mine = await app().data(createEvent, newEvent(), k);
      const theirs = await asCaller(runtime, { subject: "bob" }).data(createEvent, newEvent(), k);
      expect(theirs.id).not.toBe(mine.id);
    });
  });

  describe("output allowlist", () => {
    test("fields the output schema does not list never leave the server, nor reach the journal", async () => {
      const created = await app().call(createEvent, newEvent(), key());
      if (created.status !== "done") throw new Error("expected done");
      const [row] = await db.db.select().from(events).where(eq(events.id, created.data.id));
      expect(row?.internalNotes).toBe("created through @mrmeg/ops");
      expect(created.data).not.toHaveProperty("internalNotes");
      expect(created.data).not.toHaveProperty("createdAt");
      const fetched = await app().data(getEvent, { id: created.data.id });
      expect(Object.keys(fetched).sort()).toEqual(["capacity", "id", "ownerId", "priceCents", "seatsLeft", "sold", "startsAt", "status", "title", "version"]);
      const stored = await readJournal(runtime, created.journalId!);
      expect(stored?.result).not.toHaveProperty("internalNotes");
    });

    test("a result that does not match the output schema rolls back and is internal", async () => {
      const k = key();
      const refusal = await refusalOf(app().call(badOutput, {}, k));
      expect(refusal.code).toBe("internal");
      expect(log.entries.find((e) => e.message === "operation failed")?.fields.name).toBe("OutputMismatch");
      const rows = await db.client.unsafe(`select count(*)::int as n from ops_journal where idempotency_key = $1`, [k]);
      expect(rows[0]!.n).toBe(0);
    });
  });

  describe("refusals", () => {
    test("a declared refusal carries the definition's sentence", async () => {
      const refusal = await refusalOf(app().call(getEvent, { id: crypto.randomUUID() }));
      expect(refusal.code).toBe("event_not_found");
      expect(refusal.message).toBe("That event no longer exists. Refresh the list.");
    });

    test("a user operation without an identity is unauthenticated", async () => {
      expect((await refusalOf(asCaller(runtime, null).call(getEvent, { id: crypto.randomUUID() }))).code).toBe("unauthenticated");
    });

    test("invalid input is refused with zod's issues", async () => {
      const refusal = await refusalOf(app().call(getEvent, { id: "not-a-uuid" }));
      expect(refusal.code).toBe("invalid_input");
      expect((refusal.details as { issues: { path: string[] }[] }).issues[0]?.path).toEqual(["id"]);
    });

    test("a surface the definition does not list is forbidden", async () => {
      const refusal = await refusalOf(asCaller(runtime, alice, { surface: "widget" }).call(createEvent, newEvent(), key()));
      expect(refusal.code).toBe("forbidden");
    });

    test("an internal operation is not reachable by name", async () => {
      const refusal = await refusalOf(runtime.callByName("events.recordPayment", {}, { identity: alice }));
      expect(refusal.code).toBe("not_found");
    });

    test("an undeclared code from a handler becomes internal", async () => {
      const refusal = await refusalOf(app().call(undeclared, {}));
      expect(refusal.code).toBe("internal");
      expect(log.entries.some((e) => e.message === "undeclared refusal code" && e.fields.code === "made_up_code")).toBe(true);
    });
  });
});
