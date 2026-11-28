/**
 * Typechecked against the package's built `dist` (no source condition), to
 * prove the declarations are consumable. If a declaration import failed to
 * resolve, these types would silently become `any` and the expect-errors
 * below would be unused, failing the check.
 */
import * as z from "zod";

import { defineOperation, OpError, type OutputOf } from "@mrmeg/ops";
import { createOpsClient } from "@mrmeg/ops/client";
import { createHttpHandler } from "@mrmeg/ops/http";
import { listAssistantTools } from "@mrmeg/ops/mcp";
import { opMutation, opQuery } from "@mrmeg/ops/react-query";
import { opsFor } from "@mrmeg/ops/server";
import { asCaller } from "@mrmeg/ops/testing";

const thing = defineOperation({
  name: "things.get",
  title: "Get",
  kind: "read",
  openWorld: false,
  access: "user",
  input: z.object({ id: z.string() }),
  output: z.object({ id: z.string() }),
  errors: { gone: "It is gone." },
});

const { implement, createRuntime } = opsFor<{ tag: "db" }>();
implement(thing, async (input, ctx) => {
  const tag: "db" = ctx.db.tag;
  void tag;
  // @ts-expect-error undeclared refusal code (only fails if types are real)
  throw ctx.refuse("nope");
});
// @ts-expect-error wrong output type (only fails if types are real)
implement(thing, async () => ({ id: 1 }));

const runtime = createRuntime({ adapter: { transaction: async () => { throw new Error("x"); } }, operations: [] });
const handler: (request: Request) => Promise<Response> = createHttpHandler(runtime, { resolveIdentity: async () => null });
void handler;
void asCaller(runtime, null);

const client = createOpsClient({ baseUrl: "http://x" });
async function use() {
  const out: OutputOf<typeof thing> = await client.call(thing, { id: "1" });
  void out;
  // @ts-expect-error input type is real
  await client.call(thing, { id: 2 });
  const q = opQuery(client, thing, { id: "1" });
  const key: readonly ["things.get", { id: string }] = q.queryKey as readonly ["things.get", { id: string }];
  void key;
  void opMutation(client, thing);
  void listAssistantTools([thing]);
  const e = new OpError("gone");
  const code: string = e.code;
  void code;
}
void use;
