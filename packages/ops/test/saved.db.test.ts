/**
 * @jest-environment node
 *
 * The README's worked example: "save an event", declared once in
 * `app/saved/definitions.ts`, implemented once in `app/saved/handlers.ts`, and
 * reached by four callers (the typed client over HTTP, an assistant tool, Siri
 * over HTTP, and undo), against a real Postgres.
 */
import { createOpsClient, type FetchLike } from "@mrmeg/ops/client";
import { createHttpHandler } from "@mrmeg/ops/http";
import { createAssistantTools } from "@mrmeg/ops/mcp";
import type { Runtime } from "@mrmeg/ops/server";
import { asCaller } from "@mrmeg/ops/testing";

import { createEvent } from "./app/core/events/definitions";
import { alice, describeDb, inAnHour, key, openTestDb, type TestDb } from "./app/harness";
import { saveEvent } from "./app/saved/definitions";
import { saveEventHandler, unsaveEventHandler } from "./app/saved/handlers";
import { FAVORITES_DDL } from "./app/saved/table";
import type { Tx } from "./app/server/db/adapter";
import { resolveCaller, resolveIdentity } from "./app/server/identity";
import type { AppIdentity } from "./app/server/ops";
import { createAppRuntime } from "./app/server/registry";

describeDb("worked example: save an event", () => {
  let db: TestDb;
  let runtime: Runtime<Tx, AppIdentity>;
  let handler: (request: Request) => Promise<Response>;
  let requests = 0;

  beforeAll(async () => {
    db = await openTestDb();
    await db.client.unsafe(FAVORITES_DDL);
    runtime = createAppRuntime(db.adapter, {
      logger: { info() {}, warn() {}, error() {} },
      extraOperations: [saveEventHandler, unsaveEventHandler],
    });
    handler = createHttpHandler(runtime, { resolveIdentity, resolveCaller });
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });

  const savedRows = async () => (await db.client`select count(*)::int as n from event_favorites`)[0]!.n as number;
  const fetch: FetchLike = async (url, init) => {
    requests++;
    return handler(new Request(url, init));
  };
  const app = () => createOpsClient({ baseUrl: "http://ops.test", getToken: () => "alice", fetch, validateOutput: true });
  const make = (title: string) =>
    asCaller(runtime, alice).data(createEvent, { title, startsAt: inAnHour(), capacity: 50, priceCents: 0 }, key());
  const siri = (name: string, body: unknown) =>
    handler(
      new Request(`http://ops.test/api/ops/${name}`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer siri:alice", "Idempotency-Key": key() },
        body: JSON.stringify(body),
      }),
    );

  test("one definition, four callers, one journal", async () => {
    const picnic = await make("Picnic in the park");
    const jazz = await make("Jazz night");

    // 1. The app saves an event: typed client -> /api/ops/events.save -> handler -> Postgres.
    const first = await app().safeCall(saveEvent, { eventId: picnic.id });
    expect(first).toMatchObject({ status: "done", data: { eventId: picnic.id, saved: true } });
    expect(await savedRows()).toBe(1);

    // 2. Saving it again (a double tap, a retry) changes nothing.
    expect(await app().call(saveEvent, { eventId: picnic.id })).toEqual({ eventId: picnic.id, saved: true });
    expect(await savedRows()).toBe(1);

    // 3. An event that does not exist is the definition's own refusal.
    const missing = await app().safeCall(saveEvent, { eventId: crypto.randomUUID() });
    expect(missing.status === "refused" && [missing.error.code, missing.error.message]).toEqual([
      "event_not_found",
      "That event no longer exists. Pick another.",
    ]);

    // 4. Bad input never leaves the device.
    const before = requests;
    const bad = await app().safeCall(saveEvent, { eventId: "42" });
    expect(bad.status === "refused" && bad.error.code).toBe("invalid_input");
    expect(requests).toBe(before);

    // 5. The same definition is already an assistant tool: nothing extra was written.
    const tools = createAssistantTools(runtime);
    const tool = tools.tools.find((t) => t.name === "events_save")!;
    expect(tool).toMatchObject({
      title: "Save an event",
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      inputSchema: { type: "object", required: ["eventId"] },
    });

    // 6. An assistant saves a different event through that tool.
    const fromAssistant = await tools.callTool("events_save", { eventId: jazz.id }, { identity: alice, connectionId: "claude-1" });
    expect(fromAssistant).toMatchObject({ isError: false, structuredContent: { eventId: jazz.id, saved: true } });
    expect(await savedRows()).toBe(2);
    const wrong = await tools.callTool("events_save", { eventId: crypto.randomUUID() }, { identity: alice, connectionId: "claude-1" });
    expect(wrong.content[0]?.text).toBe("That event no longer exists. Pick another.");

    // 7. Siri may call it too; Siri may not create events, because that definition does not list siri.
    const siriSave = await siri("events.save", { eventId: jazz.id });
    expect(siriSave.status).toBe(200);
    const siriCreate = await siri("events.create", { title: "X", startsAt: inAnHour(), capacity: 1, priceCents: 0 });
    expect(siriCreate.status).toBe(403);
    expect(((await siriCreate.json()) as { error: { code: string } }).error.code).toBe("forbidden");

    // 8. Undo the app's first save: it runs events.unsave, recorded when the save happened.
    if (first.status !== "done" || !first.journalId) throw new Error("expected a journaled save");
    expect((await app().undo(first.journalId)).data).toEqual({ eventId: picnic.id, saved: false });
    expect(await savedRows()).toBe(1);

    // 9. Who did what, from the journal.
    const journal = await db.client`select operation, caller->>'surface' as surface, status from ops_journal
      where operation like 'events.%save' order by created_at`;
    expect(journal.map((row) => `${row.operation} ${row.surface} ${row.status}`)).toEqual([
      "events.save app undone",
      "events.save app done",
      "events.save assistant done",
      "events.save siri done",
      "events.unsave app done",
    ]);
  });
});
