/**
 * @jest-environment node
 */
import * as z from "zod";

import { accessRole, allowsSurface, defineOperation, type OperationDef } from "../src/index";
import { opsFor } from "../src/server/index";
import { addItem, findItem, listItems, payItem, removeItem, renameItem } from "./fixtures";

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
    [{ ...base, name: "items.top", kind: "read", sensitiveInput: true }, "sensitiveInput requires a write or an action"],
    [{ ...base, name: "items.x", undoable: true, sensitiveInput: true }, "sensitiveInput requires a write or an action"],
    [{ ...base, name: "items.x", action: true, confirm: "outside-app", sensitiveInput: true }, "sensitiveInput requires a write or an action"],
    [{ ...base, name: "items.x", errors: { "Not-Snake": "Do this." } }, 'refusal code "Not-Snake" must be snake_case'],
    [{ ...base, name: "items.x", errors: { empty: " " } }, 'refusal "empty" needs a sentence'],
    [{ ...base, name: "items.x", internal: true, surfaces: ["assistant"], description: "d" }, "an internal operation has no surfaces"],
    [{ ...base, name: "items.x", access: "admin" }, 'access must be "public", "user" or { role: "<role>" }'],
    [{ ...base, name: "items.x", access: { role: " " } }, 'access must be "public", "user" or { role: "<role>" }'],
    [{ ...base, name: "items.x", tenant: { kind: "", input: "teamId" } }, "tenant.kind is required"],
    [{ ...base, name: "items.x", tenant: { kind: "team", input: "" } }, "tenant.input must name the input field"],
    [{ ...base, name: "items.x", tenant: { kind: "team", input: "teamId" } }, 'tenant.input "teamId" is not a field of the input'],
    [{ ...base, name: "items.x", access: "public", input: z.object({ teamId: z.string() }), tenant: { kind: "team", input: "teamId" } }, "a tenant check needs a signed-in caller"],
    [{ ...base, name: "items.top", kind: "read", invalidates: [listItems] }, "a read makes nothing stale"],
    [{ ...base, name: "items.x", invalidates: [renameItem] }, 'invalidates lists read definitions only ("items.rename" is a update)'],
    [{ ...base, name: "items.x", invalidates: [{ name: "items.list", kind: "read" }] }, "invalidates lists definitions from defineOperation()"],
    [{ ...base, name: "items.top", kind: "read", offline: "queue" }, "a read cannot be queued offline"],
    [{ ...base, name: "items.pay", tags: ["money"], offline: "queue" }, "a definition tagged money cannot be queued offline"],
    [{ ...base, name: "items.x", offline: "later" }, 'offline must be "queue"'],
  ])("rejects %#", (def, message) => {
    expect(unchecked(def)).toThrow(message);
  });

  test("role, tenant, invalidates and offline are kept on the definition", () => {
    const def = defineOperation({
      ...base,
      name: "teams.rename",
      kind: "update",
      access: { role: "member" },
      tenant: { kind: "team", input: "teamId", role: "admin" },
      input: z.object({ teamId: z.string(), title: z.string() }),
      invalidates: [listItems],
      offline: "queue",
    } as const);
    expect(accessRole(def)).toBe("member");
    expect(accessRole(addItem)).toBeUndefined();
    expect(def.tenant).toEqual({ kind: "team", input: "teamId", role: "admin" });
    expect(def.invalidates).toEqual([listItems]);
    expect(addItem.offline).toBe("queue");
  });

  test("operation names are unique within a runtime", () => {
    const { implement, createRuntime } = opsFor<unknown>();
    const handler = implement(addItem, async (input) => ({ id: "1", title: input.title }));
    const adapter = { transaction: async () => { throw new Error("unused"); } };
    expect(() => createRuntime({ adapter, operations: [handler, handler] })).toThrow('two operations are named "items.add"');
  });
});
