import * as z from "zod";

import { defineOperation } from "../src/index";

export const item = z.object({ id: z.string(), title: z.string() });

export const listItems = defineOperation({
  name: "items.list",
  title: "List items",
  kind: "read",
  openWorld: false,
  access: "public",
  cache: { maxAge: 30 },
  input: z.object({ limit: z.number().int().default(10) }),
  output: z.object({ items: z.array(item) }),
});

export const findItem = defineOperation({
  name: "items.find",
  title: "Find an item",
  description: "Look up one item by id.",
  kind: "read",
  openWorld: false,
  access: "user",
  surfaces: ["assistant"],
  input: z.object({ id: z.string() }),
  output: item,
  errors: { item_not_found: "That item is gone. Refresh the list." },
});

export const addItem = defineOperation({
  name: "items.add",
  title: "Add an item",
  kind: "create",
  openWorld: false,
  access: "user",
  offline: "queue",
  invalidates: [listItems, findItem],
  input: z.object({ title: z.string().min(1) }),
  output: item,
});

export const renameItem = defineOperation({
  name: "items.rename",
  title: "Rename an item",
  description: "Give an item a new title.",
  kind: "update",
  openWorld: false,
  access: "user",
  surfaces: ["assistant", "siri"],
  undoable: true,
  input: z.object({ id: z.string(), title: z.string().min(1) }),
  output: item,
});

export const removeItem = defineOperation({
  name: "items.remove",
  title: "Remove an item",
  description: "Delete an item for good.",
  kind: "delete",
  openWorld: true,
  access: "user",
  surfaces: ["assistant"],
  confirm: "outside-app",
  input: z.object({ id: z.string() }),
  output: z.object({ removed: z.boolean() }),
});

export const payItem = defineOperation({
  name: "items.pay",
  title: "Pay for an item",
  kind: "create",
  openWorld: true,
  access: "user",
  action: true,
  tags: ["money"],
  input: z.object({ id: z.string() }),
  output: z.object({ chargeId: z.string() }),
});

export const all = [listItems, findItem, addItem, renameItem, removeItem, payItem];
