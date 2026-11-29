/**
 * Type-level tests, checked by `tsc --noEmit -p tsconfig.json` (not run by
 * `bun test`). Each `@ts-expect-error` must be needed: if the line compiles,
 * tsc fails with "Unused '@ts-expect-error' directive".
 */
import * as z from "zod";

import { defineOperation, type OutputOf } from "../src/index";
import { inverse, opsFor } from "../src/server/index";
import { createOpsClient } from "../src/client/index";

type FakeDb = { query(sql: string): Promise<unknown[]> };
type AppIdentity = { subject: string; email: string };
const { implement } = opsFor<FakeDb, AppIdentity>();

const thing = z.object({ id: z.string(), title: z.string(), version: z.number() });

const getThing = defineOperation({
  name: "things.get",
  title: "Get a thing",
  kind: "read",
  openWorld: false,
  access: "user",
  input: z.object({ id: z.string() }),
  output: thing,
  errors: { thing_not_found: "That thing is gone. Refresh the list." },
});

const renameThing = defineOperation({
  name: "things.rename",
  title: "Rename a thing",
  description: "Rename one thing.",
  kind: "update",
  openWorld: false,
  access: "user",
  surfaces: ["assistant"],
  undoable: true,
  input: z.object({ id: z.string(), title: z.string().min(1) }),
  output: thing,
  errors: { thing_not_found: "That thing is gone. Refresh the list." },
});

const payForThing = defineOperation({
  name: "things.pay",
  title: "Pay for a thing",
  kind: "create",
  openWorld: true,
  access: "user",
  action: true,
  tags: ["money"],
  input: z.object({ id: z.string() }),
  output: z.object({ chargeId: z.string() }),
  errors: { declined: "Your card was declined. Use another card." },
});

// --- handlers that agree with their definitions compile ---

implement(getThing, async (input, ctx) => {
  const id: string = input.id;
  const email: string = ctx.identity.email; // access "user": identity is not null
  void email;
  await ctx.db.query("select 1");
  if (id === "missing") throw ctx.refuse("thing_not_found");
  if (id === "nope") throw ctx.refuse("forbidden");
  return { id, title: "x", version: 1, extra: "stripped by the output schema" };
});

implement(renameThing, async (input, ctx) => {
  const result = { id: input.id, title: input.title, version: 2 };
  return { result, inverse: inverse(renameThing, { id: input.id, title: "old" }, { resource: "things", id: input.id, version: 2 }) };
});

implement(payForThing, async (input, ctx) => {
  const current = await ctx.run(getThing, { id: input.id });
  const title: string = current.title;
  void title;
  return { chargeId: "ch_1" };
});

// --- handlers that disagree are rejected ---

// @ts-expect-error input field that the definition does not have
implement(getThing, async (input) => ({ id: input.nope, title: "x", version: 1 }));

// @ts-expect-error output field of the wrong type
implement(getThing, async (input) => ({ id: input.id, title: 42, version: 1 }));

// @ts-expect-error output missing a required field
implement(getThing, async (input) => ({ id: input.id, version: 1 }));

implement(getThing, async (input, ctx) => {
  // @ts-expect-error refusal code the definition does not declare
  throw ctx.refuse("sold_out");
});

// @ts-expect-error an undoable handler must return { result, inverse }
implement(renameThing, async (input) => ({ id: input.id, title: input.title, version: 2 }));

implement(renameThing, async (input) => ({
  result: { id: input.id, title: input.title, version: 2 },
  // @ts-expect-error inverse input must match the inverse operation's input
  inverse: inverse(renameThing, { id: input.id, title: 7 }, { resource: "things", id: input.id, version: 2 }),
}));

implement(payForThing, async (input, ctx) => {
  // @ts-expect-error an action has no transaction
  void ctx.db;
  return { chargeId: input.id };
});

implement(payForThing, async (input, ctx) => {
  // @ts-expect-error an action cannot run another action
  await ctx.run(payForThing, { id: input.id });
  return { chargeId: "x" };
});

// @ts-expect-error a handler for a parsed input type that is not the definition's
implement(getThing, async (input: { id: number }) => ({ id: String(input.id), title: "x", version: 1 }));

// --- definitions that break a rule TypeScript can express are rejected ---

defineOperation({
  name: "things.ask",
  title: "Ask about things",
  kind: "read",
  openWorld: false,
  access: "user",
  // @ts-expect-error the assistant surface requires a description
  surfaces: ["assistant"],
  input: z.object({}),
  output: z.object({}),
});

defineOperation({
  name: "things.refund",
  title: "Refund",
  description: "Refund a thing.",
  kind: "update",
  openWorld: true,
  access: "user",
  tags: ["money"],
  // @ts-expect-error a definition tagged money may not list the assistant
  surfaces: ["assistant"],
  input: z.object({}),
  output: z.object({}),
});

defineOperation({
  name: "things.remove",
  title: "Remove",
  kind: "delete",
  openWorld: false,
  access: "user",
  // @ts-expect-error a delete is always destructive
  destructive: false,
  input: z.object({}),
  output: z.object({}),
});

defineOperation({
  name: "things.top",
  title: "Top things",
  kind: "read",
  openWorld: false,
  access: "user",
  // @ts-expect-error only a public read may declare a cache lifetime
  cache: { maxAge: 60 },
  input: z.object({}),
  output: z.object({}),
});

// --- role, tenant, invalidates and offline ---

const teamThings = defineOperation({
  name: "things.team",
  title: "A team's things",
  kind: "read",
  openWorld: false,
  access: { role: "member" },
  tenant: { kind: "team", input: "teamId" },
  input: z.object({ teamId: z.string() }),
  output: z.object({ ids: z.array(z.string()) }),
});

implement(teamThings, async (input, ctx) => {
  const email: string = ctx.identity.email; // a role, like "user", means a signed-in caller
  void email;
  return { ids: [input.teamId] };
});

const publicThings = defineOperation({
  name: "things.public",
  title: "Public things",
  kind: "read",
  openWorld: false,
  access: "public",
  input: z.object({}),
  output: z.object({ ids: z.array(z.string()) }),
});

implement(publicThings, async (_input, ctx) => {
  // @ts-expect-error a public definition may be called signed out
  const email: string = ctx.identity.email;
  void email;
  return { ids: [] };
});

defineOperation({
  name: "things.add",
  title: "Add a thing",
  kind: "create",
  openWorld: false,
  access: "user",
  offline: "queue",
  invalidates: [getThing, teamThings],
  input: z.object({ title: z.string() }),
  output: thing,
});

defineOperation({
  name: "things.misplaced",
  title: "Misplaced tenant",
  kind: "update",
  openWorld: false,
  access: "user",
  // @ts-expect-error tenant.input must name a field of the input
  tenant: { kind: "team", input: "teamId" },
  input: z.object({ id: z.string() }),
  output: z.object({}),
});

defineOperation({
  name: "things.open",
  title: "Open tenant",
  kind: "read",
  openWorld: false,
  access: "public",
  // @ts-expect-error a tenant check needs a signed-in caller
  tenant: { kind: "team", input: "teamId" },
  input: z.object({ teamId: z.string() }),
  output: z.object({}),
});

defineOperation({
  name: "things.stale",
  title: "Stale",
  kind: "update",
  openWorld: false,
  access: "user",
  // @ts-expect-error invalidates lists read definitions only
  invalidates: [renameThing],
  input: z.object({}),
  output: z.object({}),
});

defineOperation({
  name: "things.look",
  title: "Look",
  kind: "read",
  openWorld: false,
  access: "user",
  // @ts-expect-error a read makes nothing stale
  invalidates: [getThing],
  input: z.object({}),
  output: z.object({}),
});

defineOperation({
  name: "things.peek",
  title: "Peek",
  kind: "read",
  openWorld: false,
  access: "user",
  // @ts-expect-error a read cannot be queued offline
  offline: "queue",
  input: z.object({}),
  output: z.object({}),
});

defineOperation({
  name: "things.charge",
  title: "Charge",
  kind: "create",
  openWorld: true,
  access: "user",
  tags: ["money"],
  // @ts-expect-error a definition tagged money cannot be queued offline
  offline: "queue",
  input: z.object({}),
  output: z.object({}),
});

// --- the client is typed by the definition ---

const client = createOpsClient({ baseUrl: "http://localhost" });
async function clientTypes() {
  const got: OutputOf<typeof getThing> = await client.call(getThing, { id: "1" });
  void got;
  // @ts-expect-error input checked against the definition
  await client.call(getThing, { id: 1 });
  const safe = await client.safeCall(getThing, { id: "1" });
  if (safe.status === "refused") {
    const code:
      | "thing_not_found"
      | "unauthenticated"
      | "forbidden"
      | "invalid_input"
      | "not_found"
      | "conflict"
      | "rate_limited"
      | "update_required"
      | "busy"
      | "internal"
      | "unreachable" = safe.error.code;
    void code;
    // @ts-expect-error not a code this definition can produce
    if (safe.error.code === "sold_out") return;
  }
}
void clientTypes;
