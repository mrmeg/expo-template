/**
 * The demo server: `DATABASE_URL=... PORT=... bun server/main.ts`.
 * Installs the package's tables and the demo's, mounts the HTTP handler, and
 * sweeps the outbox on a timer.
 */
import postgres from "postgres";

import { createHttpHandler } from "@mrmeg/ops/http";
import { install } from "@mrmeg/ops/server";

import { connect, migrateDemo } from "./db/adapter.ts";
import { resolveCaller, resolveIdentity } from "./identity.ts";
import { createAppRuntime } from "./registry.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL");
const port = Number(process.env.PORT ?? 8787);

const client = postgres(url, { max: 10, onnotice: () => {} });
const { db, adapter } = connect(client);
await migrateDemo(db);
const installed = await install(adapter);
const runtime = createAppRuntime(adapter);
const handler = createHttpHandler(runtime, { resolveIdentity, resolveCaller });

const sweeper = setInterval(() => {
  runtime.sweep().catch((error) => console.error("sweep failed", error));
}, 5_000);

const server = Bun.serve({ hostname: "127.0.0.1", port, fetch: handler });
console.log(`ops demo listening on http://127.0.0.1:${server.port} (ops tables at v${installed.version})`);

async function shutdown() {
  clearInterval(sweeper);
  await server.stop();
  await runtime.idle();
  await client.end({ timeout: 5 });
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
