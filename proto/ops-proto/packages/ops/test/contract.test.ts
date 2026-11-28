import { describe, expect, test } from "bun:test";
import * as z from "zod";

import { allowsSurface, defineOperation, type OperationDef } from "../src/index.ts";
import { opsFor } from "../src/server/index.ts";
import { addItem, findItem, payItem, removeItem, renameItem } from "./fixtures.ts";

/** Bypass the compile-time checks to exercise the runtime ones. */
const unchecked = (def: Record<string, unknown>) => () => defineOperation(def as unknown as OperationDef);
const base = { title: "T", kind: "update", openWorld: false, access: "user", input: z.object({}), output: z.object({}) };

describe("defineOperation", () => {
  test("normalizes destructive: a delete always is", () => {
    expect(removeItem.destructive).toBe(true);
    expect(renameItem.destructive).toBe(false);
  });

  test("the app is always a surface; others only when listed", () => {
    expect(allowsSurface(addItem, "app")).toBe(true);
    expect(allowsSurface(addItem, "assistant")).toBe(false);
    expect(allowsSurface(renameItem, "siri")).toBe(true);
    expect(allowsSurface(renameItem, "widget")).toBe(false);
    expect(allowsSurface(findItem, "assistant")).toBe(true);
    expect(payItem.tags).toEqual(["money"]);
  });

  test.each([
    [{ ...base, name: "noDot" }, "name must be `domain.verb`"],
    [{ ...base, name: "Items.add" }, "name must be `domain.verb`"],
    [{ ...base, name: "items.ask", surfaces: ["assistant"] }, "description is required once surfaces include the assistant"],
    [{ ...base, name: "items.ask", surfaces: ["fax"] }, 'unknown surface "fax"'],
    [{ ...base, name: "items.drop", kind: "delete", destructive: false }, "a delete is always destructive"],
    [{ ...base, name: "items.top", kind: "read", undoable: true }, "a read cannot be undoable"],
    [{ ...base, name: "items.top", kind: "read", access: "user", cache: { maxAge: 5 } }, "only a public read may declare a cache lifetime"],
    [{ ...base, name: "items.top", cache: { maxAge: 5 } }, "only a public read may declare a cache lifetime"],
    [{ ...base, name: "items.pay", action: true, undoable: true }, "an action cannot be undoable"],
    [{ ...base, name: "items.x", errors: { "Not-Snake": "Do this." } }, 'refusal code "Not-Snake" must be snake_case'],
    [{ ...base, name: "items.x", errors: { empty: " " } }, 'refusal "empty" needs a sentence'],
    [{ ...base, name: "items.x", internal: true, surfaces: ["assistant"], description: "d" }, "an internal operation has no surfaces"],
  ])("rejects %#", (def, message) => {
    expect(unchecked(def)).toThrow(message);
  });

  test("operation names are unique within a runtime", () => {
    const { implement, createRuntime } = opsFor<unknown>();
    const handler = implement(addItem, async (input) => ({ id: "1", title: input.title }));
    const adapter = { transaction: async () => { throw new Error("unused"); } };
    expect(() => createRuntime({ adapter, operations: [handler, handler] })).toThrow('two operations are named "items.add"');
  });
});
