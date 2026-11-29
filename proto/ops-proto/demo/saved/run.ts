/** Runs "save an event" from four callers against a real Postgres and prints what each one gets. */
import { createOpsClient, type FetchLike } from "@mrmeg/ops/client";
import { createHttpHandler } from "@mrmeg/ops/http";
import { createAssistantTools } from "@mrmeg/ops/mcp";
import { asCaller } from "@mrmeg/ops/testing";

import { createEvent } from "../core/events/contracts.ts";
import { resolveCaller, resolveIdentity } from "../server/identity.ts";
import { createAppRuntime } from "../server/registry.ts";
import { alice, inAnHour, key, openTestDb } from "../test/harness.ts";
import { saveEvent, unsaveEvent } from "./definitions.ts";
import { saveEventHandler, unsaveEventHandler } from "./handlers.ts";
import { FAVORITES_DDL } from "./table.ts";

const say = (title: string, value?: unknown) =>
  console.log(value === undefined ? `\n== ${title}` : `${title}: ${typeof value === "string" ? value : JSON.stringify(value)}`);

const db = await openTestDb();
await db.client.unsafe(FAVORITES_DDL);
const quiet = { info() {}, warn() {}, error() {} };
const runtime = createAppRuntime(db.adapter, { logger: quiet, extraOperations: [saveEventHandler, unsaveEventHandler] });
const handler = createHttpHandler(runtime, { resolveIdentity, resolveCaller });
const savedRows = async () => (await db.client`select count(*)::int as n from event_favorites`)[0]!.n as number;

let requests = 0;
const fetch: FetchLike = async (url, init) => {
  requests++;
  return handler(new Request(url, init));
};
const app = createOpsClient({ baseUrl: "http://ops.test", getToken: () => "alice", fetch, validateOutput: true });

const make = (title: string) => asCaller(runtime, alice).data(createEvent, { title, startsAt: inAnHour(), capacity: 50, priceCents: 0 }, key());
const picnic = await make("Picnic in the park");
const jazz = await make("Jazz night");

say("1. The app saves an event (typed client -> /api/ops/events.save -> handler -> Postgres)");
const first = await app.safeCall(saveEvent, { eventId: picnic.id });
say("result", first.status === "done" ? first.data : first);
say("rows in event_favorites", await savedRows());

say("2. The app saves the same event again (double tap, retry)");
say("result", await app.call(saveEvent, { eventId: picnic.id }));
say("rows in event_favorites", await savedRows());

say("3. An event that does not exist");
const missing = await app.safeCall(saveEvent, { eventId: crypto.randomUUID() });
if (missing.status === "refused") say("refused", { code: missing.error.code, message: missing.error.message });

say("4. Bad input never leaves the device");
const before = requests;
const bad = await app.safeCall(saveEvent, { eventId: "42" });
if (bad.status === "refused") say("refused", { code: bad.error.code, requestsSent: requests - before });

say("5. The same definition is already an assistant tool: nothing extra was written");
const tools = createAssistantTools(runtime);
const tool = tools.tools.find((t) => t.name === "events_save")!;
console.log(JSON.stringify({ name: tool.name, title: tool.title, description: tool.description, annotations: tool.annotations, inputSchema: tool.inputSchema }, null, 2));

say("6. An assistant saves a different event through that tool");
const fromAssistant = await tools.callTool("events_save", { eventId: jazz.id }, { identity: alice, connectionId: "claude-1" });
say("tool answer", fromAssistant.content[0]?.text);
say("rows in event_favorites", await savedRows());
const wrong = await tools.callTool("events_save", { eventId: crypto.randomUUID() }, { identity: alice, connectionId: "claude-1" });
say("tool answer for a missing event", wrong.content[0]?.text);

say("7. Siri may call it too; Siri may not create events, because that definition does not list siri");
const siri = (name: string, body: unknown) =>
  handler(
    new Request(`http://ops.test/api/ops/${name}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer siri:alice", "Idempotency-Key": key() },
      body: JSON.stringify(body),
    }),
  );
const siriSave = await siri("events.save", { eventId: jazz.id });
say("siri -> events.save", `${siriSave.status} ${JSON.stringify(await siriSave.json())}`);
const siriCreate = await siri("events.create", { title: "X", startsAt: inAnHour(), capacity: 1, priceCents: 0 });
say("siri -> events.create", `${siriCreate.status} ${JSON.stringify(await siriCreate.json())}`);

say("8. Undo the app's first save (it runs events.unsave, recorded when the save happened)");
if (first.status === "done" && first.journalId) say("undo", (await app.undo(first.journalId)).data);
say("rows in event_favorites", await savedRows());

say("9. Who did what, from the journal");
const journal = await db.client`select operation, caller->>'surface' as surface, status from ops_journal where operation like 'events.%save' order by created_at`;
for (const row of journal) console.log(`  ${row.operation.padEnd(14)} by ${String(row.surface).padEnd(9)} ${row.status}`);

void unsaveEvent;
await runtime.idle();
await db.close();
