/**
 * @jest-environment node
 *
 * Roles and tenants: the runtime asks the app's `authorize`, inside the call's
 * transaction and before the handler, and refuses `forbidden` on false.
 */
import { sql } from "drizzle-orm";
import * as z from "zod";

import { defineOperation } from "@mrmeg/ops";
import type { AccessRequirement, Runtime } from "@mrmeg/ops/server";
import { asCaller, refusalOf } from "@mrmeg/ops/testing";

import { alice, bob, describeDb, key, openTestDb, type TestDb } from "./app/harness";
import type { Tx } from "./app/server/db/adapter";
import { implement, type AppIdentity } from "./app/server/ops";
import { createAppRuntime } from "./app/server/registry";

describeDb("role and tenant checks", () => {
  const ok = z.object({ ok: z.boolean() });

  const readTeam = defineOperation({
    name: "teams.read",
    title: "Read a team",
    kind: "read",
    openWorld: false,
    access: "user",
    tenant: { kind: "team", input: "teamId" },
    input: z.object({ teamId: z.string() }),
    output: ok,
  });
  const renameTeam = defineOperation({
    name: "teams.rename",
    title: "Rename a team",
    kind: "update",
    openWorld: false,
    access: { role: "member" },
    tenant: { kind: "team", input: "teamId", role: "admin" },
    input: z.object({ teamId: z.string(), title: z.string() }),
    output: ok,
  });
  const archiveTeam = defineOperation({
    name: "teams.archive",
    title: "Archive a team",
    description: "Archive a team. Asked from outside the app, it waits for approval.",
    kind: "update",
    openWorld: false,
    access: "user",
    surfaces: ["assistant"],
    confirm: "outside-app",
    tenant: { kind: "team", input: "teamId" },
    input: z.object({ teamId: z.string() }),
    output: ok,
  });
  const chargeTeam = defineOperation({
    name: "teams.charge",
    title: "Charge a team",
    kind: "create",
    action: true,
    openWorld: true,
    access: "user",
    tenant: { kind: "team", input: "teamId" },
    input: z.object({ teamId: z.string() }),
    output: ok,
  });

  /** Alice is a member with the admin role in team t1; Bob belongs to no team. */
  const members: Record<string, { roles: string[]; teams: Record<string, string[]> }> = {
    alice: { roles: ["member"], teams: { t1: ["admin"] } },
    bob: { roles: ["member"], teams: {} },
  };
  const asked: { subject: string; operation: string; requirement: AccessRequirement; isolation: string }[] = [];
  const ran: string[] = [];

  let db: TestDb;
  let runtime: Runtime<Tx, AppIdentity>;

  beforeAll(async () => {
    db = await openTestDb();
    runtime = createAppRuntime(db.adapter, {
      logger: { info() {}, warn() {}, error() {} },
      extraOperations: [
        implement(readTeam, async () => (ran.push("teams.read"), { ok: true })),
        implement(renameTeam, async () => (ran.push("teams.rename"), { ok: true })),
        implement(archiveTeam, async () => (ran.push("teams.archive"), { ok: true })),
        implement(chargeTeam, async () => (ran.push("teams.charge"), { ok: true })),
      ],
      authorize: async (ctx, requirement) => {
        // Inside the call's transaction: the same snapshot the handler would see.
        const [row] = await ctx.db.execute(sql`select current_setting('transaction_isolation') as isolation`);
        asked.push({ subject: ctx.identity.subject, operation: ctx.operation.name, requirement, isolation: String(row?.isolation) });
        const member = members[ctx.identity.subject];
        if (!member) return false;
        if (requirement.role && !member.roles.includes(requirement.role)) return false;
        if (requirement.tenant) {
          const roles = member.teams[requirement.tenant.id];
          if (!roles || (requirement.tenant.role && !roles.includes(requirement.tenant.role))) return false;
        }
        return true;
      },
    });
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });
  beforeEach(async () => {
    await db.reset();
    asked.length = 0;
    ran.length = 0;
  });

  const journalRows = async (operation: string) =>
    Number((await db.client.unsafe(`select count(*)::int as n from ops_journal where operation = $1`, [operation]))[0]!.n);

  test("authorize false refuses before the handler runs", async () => {
    const refusal = await refusalOf(asCaller(runtime, bob).call(renameTeam, { teamId: "t1", title: "Mine" }));
    expect(refusal.code).toBe("forbidden");
    expect(refusal.message).toBe("You don't have access to this. Ask the owner to share it with you.");
    expect(ran).toEqual([]);
    expect(await journalRows("teams.rename")).toBe(0);
    expect((await refusalOf(asCaller(runtime, bob).call(readTeam, { teamId: "t1" }))).code).toBe("forbidden");
    expect(ran).toEqual([]);
  });

  test("it is asked inside the call's transaction, with the role and the tenant read from the input", async () => {
    expect(await asCaller(runtime, alice).data(renameTeam, { teamId: "t1", title: "Ours" })).toEqual({ ok: true });
    expect(await asCaller(runtime, alice).data(readTeam, { teamId: "t1" })).toEqual({ ok: true });
    expect(asked).toEqual([
      {
        subject: "alice",
        operation: "teams.rename",
        requirement: { role: "member", tenant: { kind: "team", id: "t1", role: "admin" } },
        isolation: "serializable",
      },
      { subject: "alice", operation: "teams.read", requirement: { tenant: { kind: "team", id: "t1" } }, isolation: "repeatable read" },
    ]);
    expect(ran).toEqual(["teams.rename", "teams.read"]);
    // Another tenant is another answer.
    expect((await refusalOf(asCaller(runtime, alice).call(readTeam, { teamId: "t2" }))).code).toBe("forbidden");
  });

  test("a signed-out caller is unauthenticated before authorize is asked", async () => {
    expect((await refusalOf(asCaller(runtime, null).call(renameTeam, { teamId: "t1", title: "X" }))).code).toBe("unauthenticated");
    expect(asked).toEqual([]);
  });

  test("outside the app, a refused call is never stored for approval; an allowed one is checked again on approval", async () => {
    const bobsAssistant = asCaller(runtime, bob, { surface: "assistant" });
    expect((await refusalOf(bobsAssistant.call(archiveTeam, { teamId: "t1" }))).code).toBe("forbidden");
    expect(await asCaller(runtime, bob).pending()).toEqual([]);

    const asked_ = await asCaller(runtime, alice, { surface: "assistant" }).call(archiveTeam, { teamId: "t1" });
    if (asked_.status !== "awaiting_confirmation") throw new Error("expected a pending call");
    expect(ran).toEqual([]);
    expect(await asCaller(runtime, alice).approve(asked_.journalId)).toMatchObject({ status: "done", data: { ok: true } });
    expect(asked.map((entry) => `${entry.subject} ${entry.operation}`)).toEqual(["bob teams.archive", "alice teams.archive", "alice teams.archive"]);
    expect(ran).toEqual(["teams.archive"]);
  });

  test("an action is checked before it runs, in the transaction that claims it", async () => {
    expect((await refusalOf(asCaller(runtime, bob).call(chargeTeam, { teamId: "t1" }, key()))).code).toBe("forbidden");
    expect(ran).toEqual([]);
    expect(await journalRows("teams.charge")).toBe(0);
    expect(await asCaller(runtime, alice).data(chargeTeam, { teamId: "t1" }, key())).toEqual({ ok: true });
    expect(asked.map((entry) => [entry.subject, entry.isolation])).toEqual([
      ["bob", "read committed"],
      ["alice", "read committed"],
    ]);
  });
});
