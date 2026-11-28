// Node (not Bun) loads the BUILT package: Node ESM rejects extensionless or
// .ts relative specifiers, so this proves dist runs where the HTTP handler
// will be mounted under Node/Express. No database: the adapter is a stub.
import assert from "node:assert/strict";

import * as z from "zod";

import * as root from "@mrmeg/ops";
import * as client from "@mrmeg/ops/client";
import * as http from "@mrmeg/ops/http";
import * as mcp from "@mrmeg/ops/mcp";
import * as reactQuery from "@mrmeg/ops/react-query";
import * as server from "@mrmeg/ops/server";
import * as testing from "@mrmeg/ops/testing";

const resolved = import.meta.resolve("@mrmeg/ops/http");
assert.match(resolved, /\/packages\/ops\/dist\/http\/index\.js$/);

const ping = root.defineOperation({
  name: "probe.ping",
  title: "Ping",
  kind: "read",
  openWorld: false,
  access: "public",
  input: z.object({}),
  output: z.object({ ok: z.boolean() }),
});
const { implement, createRuntime } = server.opsFor();
const runtime = createRuntime({
  adapter: { transaction: async () => { throw new Error("no database in this check"); } },
  operations: [implement(ping, async () => ({ ok: true }))],
  logger: { info() {}, warn() {}, error() {} },
});
const handler = http.createHttpHandler(runtime, { resolveIdentity: async () => null });

const missing = await handler(new Request("http://x/api/ops/nope.nope"));
assert.equal(missing.status, 404);
assert.equal((await missing.json()).error.code, "not_found");

// The adapter throws: an internal refusal with a crypto.randomUUID() reference.
const failed = await handler(new Request("http://x/api/ops/probe.ping"));
assert.equal(failed.status, 500);
const body = await failed.json();
assert.equal(body.error.code, "internal");
assert.match(body.error.details.reference, /^[0-9a-f-]{36}$/);

assert.equal(typeof client.createOpsClient, "function");
assert.equal(typeof reactQuery.opQuery, "function");
assert.equal(typeof mcp.listAssistantTools, "function");
assert.equal(typeof testing.asCaller, "function");
console.log(`node ${process.version}: 7 entries loaded from dist; 404 and 500 answered as expected`);
