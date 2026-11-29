/**
 * @jest-environment node
 *
 * The tasks operations as an assistant sees them: the tool list comes from the
 * definitions' `surfaces`, and a call runs as the assistant surface, through
 * the same handlers and checks as the app. Needs TEMPLATE_TEST_DATABASE_URL.
 */
import { createAssistantTools } from "@mrmeg/ops/mcp";
import { asCaller } from "@mrmeg/ops/testing";

import { createTask, tasksBoard } from "@/core/tasks/operations";
import type { AppIdentity, Tx } from "@/server/ops/ops";
import { createAppRuntime, type AppRuntime } from "@/server/ops/runtime";
import { taskEvents } from "@/server/tasks/effects";
import { alice, bob, describeDb, key, openTestDb, type TestDb } from "@/test/db";

describeDb("tasks as assistant tools", () => {
  let db: TestDb;
  let runtime: AppRuntime;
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
    jest.spyOn(taskEvents, "log").mockImplementation(() => {});
    await runtime.idle();
    await db.reset();
  });

  const add = (title: string) => asCaller(runtime, alice).data(createTask, { title }, key());
  const connection = { identity: alice, connectionId: "claude-1" };

  test("only complete, reopen and remove are tools: the board, create and addSamples list no assistant surface", () => {
    expect(tools.tools.map((tool) => tool.name)).toEqual(["tasks_complete", "tasks_reopen", "tasks_remove"]);
    const complete = tools.tools.find((tool) => tool.name === "tasks_complete")!;
    expect(complete).toMatchObject({
      title: "Complete a task",
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      inputSchema: { type: "object", required: ["id"] },
    });
    expect(tools.tools.find((tool) => tool.name === "tasks_remove")).toMatchObject({
      annotations: { destructiveHint: true },
    });
  });

  test("an assistant completes a task; the board shows it done", async () => {
    const task = await add("Water the plants");
    const result = await tools.callTool("tasks_complete", { id: task.id }, connection);
    expect(result).toMatchObject({ isError: false, structuredContent: { id: task.id, doneAt: expect.any(String) } });
    expect((await asCaller(runtime, alice).data(tasksBoard, {})).done.count).toBe(1);
  });

  test("an assistant's remove waits for approval in the app, then runs", async () => {
    const task = await add("Old task");
    const result = await tools.callTool("tasks_remove", { id: task.id }, connection);
    expect(result.isError).toBe(false);
    expect(result.content[0]?.text).toContain("Waiting for the user to approve \"Remove a task\" in the app");
    expect((await asCaller(runtime, alice).data(tasksBoard, {})).open.count).toBe(1);

    const [pending] = await asCaller(runtime, alice).pending();
    expect(pending).toMatchObject({ operation: "tasks.remove", surface: "assistant" });
    await asCaller(runtime, alice).approve(pending!.journalId);
    expect((await asCaller(runtime, alice).data(tasksBoard, {})).open.count).toBe(0);
  });

  test("another person's task is the definition's sentence, not a leak", async () => {
    const task = await add("Private");
    const result = await tools.callTool("tasks_complete", { id: task.id }, { identity: bob, connectionId: "claude-2" });
    expect(result).toMatchObject({ isError: true, _meta: { "mrmeg/code": "task_not_found" } });
    expect(result.content[0]?.text).toBe("That task no longer exists. Refresh your list.");
  });

  test("a tool the definitions do not offer is refused", async () => {
    expect((await tools.callTool("tasks_create", { title: "From a model" }, connection)).isError).toBe(true);
    expect((await asCaller(runtime, alice).data(tasksBoard, {})).open.count).toBe(0);
  });
});
