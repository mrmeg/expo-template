/**
 * @jest-environment node
 *
 * Runtime options that need no database: what `createRuntime` rejects, and
 * `instrument` wrapping each call (over an adapter that runs no SQL).
 */
import * as z from "zod";

import { defineOperation } from "../src/index";
import { DEFAULT_RETENTION, opsFor, type OpSpan, type OpsAdapter } from "../src/server/index";
import { asCaller, refusalOf } from "../src/testing/index";
import { listItems } from "./fixtures";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Runs every transaction with a handle that answers each query with no rows. */
const noRows: OpsAdapter<null> = { transaction: (_mode, fn) => fn({ db: null, query: async () => [] }) };

const { implement, createRuntime } = opsFor<null>();
const list = implement(listItems, async () => ({ items: [{ id: "1", title: "Milk", internal: "stripped" }] }));

const teamRead = defineOperation({
  name: "teams.get",
  title: "Get a team",
  kind: "read",
  openWorld: false,
  access: "user",
  tenant: { kind: "team", input: "teamId" },
  input: z.object({ teamId: z.string() }),
  output: z.object({ id: z.string() }),
});
const adminRead = defineOperation({
  name: "admin.stats",
  title: "Stats",
  kind: "read",
  openWorld: false,
  access: { role: "admin" },
  input: z.object({}),
  output: z.object({ n: z.number() }),
});

describe("createRuntime", () => {
  test.each([
    [teamRead, '"teams.get" declares a tenant, so createRuntime needs an authorize function'],
    [adminRead, '"admin.stats" declares a role, so createRuntime needs an authorize function'],
  ])("a definition with a role or tenant needs authorize (%#)", (definition, message) => {
    const impl = implement(definition, async () => ({ id: "t", n: 1 }) as never);
    expect(() => createRuntime({ adapter: noRows, operations: [impl] })).toThrow(message);
    expect(() => createRuntime({ adapter: noRows, operations: [impl], authorize: async () => true })).not.toThrow();
  });

  test.each([["journalMs" as const], ["deliveredMs" as const], ["deadMs" as const]])("retention.%s may be lengthened, never shortened", (key) => {
    expect(() => createRuntime({ adapter: noRows, operations: [], retention: { [key]: DEFAULT_RETENTION[key] - 1 } })).toThrow(
      `retention.${key} may only lengthen the default`,
    );
    expect(() => createRuntime({ adapter: noRows, operations: [], retention: { [key]: DEFAULT_RETENTION[key] + DAY_MS } })).not.toThrow();
  });

  test("the retention defaults are 30, 7 and 30 days", () => {
    expect(DEFAULT_RETENTION).toEqual({ journalMs: 30 * DAY_MS, deliveredMs: 7 * DAY_MS, deadMs: 30 * DAY_MS });
  });

  test("the outbox lease must be a positive duration", () => {
    expect(() => createRuntime({ adapter: noRows, operations: [], outbox: { leaseMs: 0 } })).toThrow("outbox.leaseMs must be a positive number");
  });

  test("start() owns one set of timers until stop()", async () => {
    const runtime = createRuntime({ adapter: noRows, operations: [] });
    expect(() => runtime.start({ sweepEveryMs: -1 })).toThrow("sweepEveryMs must be a positive number");
    runtime.start({ sweepEveryMs: 60_000, pruneEveryMs: 60_000 });
    expect(() => runtime.start()).toThrow("already started");
    await runtime.stop();
    runtime.start();
    await runtime.stop();
    await expect(runtime.stop()).resolves.toBeUndefined();
  });
});

describe("instrument", () => {
  test("wraps each call with its name, kind and surface, and sees refusals", async () => {
    const spans: { span: OpSpan; outcome: string }[] = [];
    const runtime = createRuntime({
      adapter: noRows,
      operations: [list],
      logger: { info() {}, warn() {}, error() {} },
      instrument: async (span, run) => {
        try {
          const result = await run();
          spans.push({ span, outcome: "ok" });
          return result;
        } catch (error) {
          spans.push({ span, outcome: (error as { code?: string }).code ?? "error" });
          throw error;
        }
      },
    });
    expect(await asCaller(runtime, null).data(listItems, { limit: 1 })).toEqual({ items: [{ id: "1", title: "Milk" }] });
    expect(await asCaller(runtime, null, { surface: "widget" }).call(listItems, {}).catch((e: { code: string }) => e.code)).toBe("forbidden");
    expect((await refusalOf(asCaller(runtime, null).call(listItems, { limit: "x" as unknown as number }))).code).toBe("invalid_input");
    expect(spans).toEqual([
      { span: { name: "items.list", kind: "read", surface: "app" }, outcome: "ok" },
      { span: { name: "items.list", kind: "read", surface: "widget" }, outcome: "forbidden" },
      { span: { name: "items.list", kind: "read", surface: "app" }, outcome: "invalid_input" },
    ]);
  });
});
