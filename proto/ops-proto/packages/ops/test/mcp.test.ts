import { describe, expect, test } from "bun:test";
import * as z from "zod";

import { defineOperation, type AnyContract } from "../src/index.ts";
import { MAX_TOOL_NAME_LENGTH, listAssistantTools, toolName } from "../src/mcp/index.ts";
import { all, findItem, removeItem, renameItem } from "./fixtures.ts";

describe("assistant tool list", () => {
  const tools = listAssistantTools(all);

  test("lists exactly the operations whose surfaces include the assistant", () => {
    expect(tools.map((tool) => tool.name)).toEqual(["items_find", "items_rename", "items_remove"]);
  });

  test("descriptor shape: name, title, description, JSON Schema in and out, explicit hints", () => {
    const rename = tools.find((tool) => tool.name === "items_rename")!;
    expect(rename).toEqual({
      name: "items_rename",
      title: "Rename an item",
      description: "Give an item a new title.",
      inputSchema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        properties: { id: { type: "string" }, title: { type: "string", minLength: 1 } },
        required: ["id", "title"],
      },
      outputSchema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        properties: { id: { type: "string" }, title: { type: "string" } },
        required: ["id", "title"],
        additionalProperties: false,
      },
      annotations: { title: "Rename an item", readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      _meta: { "mrmeg/operation": "items.rename" },
    });
  });

  test("hints are derived from kind, destructive and openWorld", () => {
    const hints = Object.fromEntries(tools.map((tool) => [tool.name, tool.annotations]));
    expect(hints.items_find).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
    expect(hints.items_remove).toMatchObject({ readOnlyHint: false, destructiveHint: true, openWorldHint: true });
    for (const tool of tools) {
      for (const hint of ["readOnlyHint", "destructiveHint", "openWorldHint"] as const) expect(typeof tool.annotations[hint]).toBe("boolean");
    }
  });

  test("a tool that may wait for confirmation advertises no output schema", () => {
    expect(tools.find((tool) => tool.name === "items_remove")).not.toHaveProperty("outputSchema");
    expect(removeItem.confirm).toBe("outside-app");
    expect(tools.find((tool) => tool.name === "items_find")!.outputSchema).toBeDefined();
    void findItem;
    void renameItem;
  });

  test("money + assistant is rejected when defined, and again when listed", () => {
    const define = () =>
      defineOperation({
        name: "items.refund",
        title: "Refund",
        description: "Refund an item.",
        kind: "update",
        openWorld: true,
        access: "user",
        tags: ["money"],
        // @ts-expect-error rejected by the types too
        surfaces: ["assistant"],
        input: z.object({}),
        output: z.object({}),
      });
    expect(define).toThrow("a contract tagged money may not list the assistant surface");
    const forged = { ...renameItem, name: "items.refund", tags: ["money"] } as AnyContract;
    expect(() => listAssistantTools([forged])).toThrow("tagged money");
  });

  test("tool names are checked against the 64-character limit", () => {
    expect(toolName("events.update")).toBe("events_update");
    const long = `${"a".repeat(40)}.${"b".repeat(MAX_TOOL_NAME_LENGTH - 40)}`;
    expect(() => toolName(long)).toThrow(`is ${long.length} characters; the limit is 64`);
    expect(toolName(`${"a".repeat(40)}.${"b".repeat(23)}`)).toHaveLength(64);
  });

  test("a non-object output cannot be a tool (MCP requires an object root)", () => {
    const listy = defineOperation({
      name: "items.titles",
      title: "Titles",
      description: "All item titles.",
      kind: "read",
      openWorld: false,
      access: "user",
      surfaces: ["assistant"],
      input: z.object({}),
      output: z.array(z.string()),
    });
    expect(() => listAssistantTools([listy])).toThrow("items.titles output must be a z.object()");
  });
});
