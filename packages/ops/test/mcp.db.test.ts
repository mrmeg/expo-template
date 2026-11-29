/**
 * @jest-environment node
 */
import { eq } from "drizzle-orm";

import { createAssistantTools } from "@mrmeg/ops/mcp";
import type { Runtime } from "@mrmeg/ops/server";
import { asCaller } from "@mrmeg/ops/testing";

import { createEvent } from "./app/core/events/definitions";
import type { Tx } from "./app/server/db/adapter";
import { events } from "./app/server/db/schema";
import type { AppIdentity } from "./app/server/ops";
import { createAppRuntime } from "./app/server/registry";
import { notifier } from "./app/server/services";
import { alice, bob, describeDb, inAnHour, key, openTestDb, type TestDb } from "./app/harness";

describeDb("assistant tools from the fixture app", () => {
  let db: TestDb;
  let runtime: Runtime<Tx, AppIdentity>;
  let tools: ReturnType<typeof createAssistantTools<Tx, AppIdentity>>;

  beforeAll(async () => {
    db = await openTestDb();
    runtime = createAppRuntime(db.adapter, { logger: { info() {}, warn() {}, error() {} } });
    tools = createAssistantTools(runtime);
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });
  beforeEach(async () => {
    await db.reset();
    notifier.reset();
  });

  const anEvent = () => asCaller(runtime, alice).data(createEvent, { title: "Picnic", startsAt: inAnHour(), capacity: 10, priceCents: 0 }, key());

  describe("assistant tools from the fixture registry", () => {
    test("only the assistant-surface operations are tools; checkout (money) and recordPayment (internal) are not", () => {
      expect(tools.tools.map((tool) => tool.name)).toEqual(["events_update", "events_cancel"]);
    });

    test("callTool runs as the assistant: a confirm operation comes back waiting, and nothing changes until the app approves", async () => {
      const event = await anEvent();
      const result = await tools.callTool("events_cancel", { id: event.id, reason: "rain" }, { identity: alice, connectionId: "claude-1" });
      expect(result.isError).toBe(false);
      expect(result.structuredContent).toBeUndefined();
      expect(result.content[0]?.text).toContain('Waiting for the user to approve "Cancel an event" in the app');
      const journalId = result._meta?.["mrmeg/journalId"] as string;
      const [before] = await db.db.select({ status: events.status }).from(events).where(eq(events.id, event.id));
      expect(before?.status).toBe("scheduled");

      const [pending] = await asCaller(runtime, alice).pending();
      expect(pending).toMatchObject({ journalId, surface: "assistant" });
      await asCaller(runtime, alice).approve(journalId);
      const [after] = await db.db.select({ status: events.status }).from(events).where(eq(events.id, event.id));
      expect(after?.status).toBe("cancelled");
    });

    test("callTool returns structured output for a tool that completes", async () => {
      const event = await anEvent();
      const result = await tools.callTool("events_update", { id: event.id, title: "Barbecue" }, { identity: alice });
      expect(result.isError).toBe(false);
      expect(result.structuredContent).toMatchObject({ id: event.id, title: "Barbecue", version: 2 });
      expect(JSON.parse(result.content[0]!.text)).toEqual(result.structuredContent!);
    });

    test("a refusal becomes its sentence", async () => {
      const event = await anEvent();
      const forbidden = await tools.callTool("events_update", { id: event.id, title: "Mine" }, { identity: bob });
      expect(forbidden).toMatchObject({ isError: true, _meta: { "mrmeg/code": "forbidden" } });
      expect(forbidden.content[0]?.text).toBe("You don't have access to this. Ask the owner to share it with you.");
      const missing = await tools.callTool("events_update", { id: crypto.randomUUID(), title: "X" }, { identity: alice });
      expect(missing.content[0]?.text).toBe("That event no longer exists. Refresh the list.");
      const invalid = await tools.callTool("events_update", { id: "nope" }, { identity: alice });
      expect(invalid.content[0]?.text).toMatch(/^Some details aren't valid\. Correct them and try again\. \(id: /);
      const anonymous = await tools.callTool("events_update", { id: event.id }, { identity: null });
      expect(anonymous.content[0]?.text).toBe("Sign in, then try again.");
      expect((await tools.callTool("events_checkout", {}, { identity: alice })).isError).toBe(true);
    });
  });
});
