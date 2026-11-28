/**
 * Type-level tests, checked by `tsc --noEmit -p tsconfig.json` (not run by
 * `bun test`). Each `@ts-expect-error` must be needed: if the line compiles,
 * tsc fails with "Unused '@ts-expect-error' directive".
 */
import * as z from "zod";

import { defineOperation, type OutputOf } from "../src/index.ts";
import { inverse, opsFor } from "../src/server/index.ts";
import { createOpsClient } from "../src/client/index.ts";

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

// --- handlers that agree with their contracts compile ---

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

// @ts-expect-error input field that the contract does not have
implement(getThing, async (input) => ({ id: input.nope, title: "x", version: 1 }));

// @ts-expect-error output field of the wrong type
implement(getThing, async (input) => ({ id: input.id, title: 42, version: 1 }));

// @ts-expect-error output missing a required field
implement(getThing, async (input) => ({ id: input.id, version: 1 }));

implement(getThing, async (input, ctx) => {
  // @ts-expect-error refusal code the contract does not declare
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

// @ts-expect-error a handler for a parsed input type that is not the contract's
implement(getThing, async (input: { id: number }) => ({ id: String(input.id), title: "x", version: 1 }));

// --- contracts that break a rule TypeScript can express are rejected ---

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
  // @ts-expect-error a contract tagged money may not list the assistant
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

// --- the client is typed by the contract ---

const client = createOpsClient({ baseUrl: "http://localhost" });
async function clientTypes() {
  const got: OutputOf<typeof getThing> = await client.call(getThing, { id: "1" });
  void got;
  // @ts-expect-error input checked against the contract
  await client.call(getThing, { id: 1 });
  const safe = await client.safeCall(getThing, { id: "1" });
  if (safe.status === "refused") {
    const code: "thing_not_found" | "unauthenticated" | "forbidden" | "invalid_input" | "not_found" | "conflict" | "rate_limited" | "busy" | "internal" | "unreachable" = safe.error.code;
    void code;
    // @ts-expect-error not a code this contract can produce
    if (safe.error.code === "sold_out") return;
  }
}
void clientTypes;
