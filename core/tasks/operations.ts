/**
 * The Tasks demo's operations, as definitions: one person's to-do list.
 *
 * Every caller imports this file: the screen (through the typed client), the
 * web loader (in-process), the server's handlers (`server/tasks/`) and the
 * assistant tool list. So it imports only zod and `@mrmeg/ops`
 * (`ops/core-imports`).
 *
 * A released definition only changes by addition (`bun run ops:snapshot:check`
 * against `core/operations.snapshot.json`): a new optional input field, output
 * field, error code or surface. Anything else is a new operation name.
 */
import * as z from "zod";

import { defineOperation } from "@mrmeg/ops";

/** The one sentence every write on a missing task answers with. */
const TASK_NOT_FOUND = "That task no longer exists. Refresh your list.";
/** A queued change that rested on an older version of the task. */
const TASK_CHANGED = "This task changed since you last saw it. Check it, then try again.";

/**
 * The version of the task the person was looking at. A write that may be sent
 * long after it was made (`offline: "queue"`) carries it, so it is refused
 * rather than laid over somebody's later change.
 */
const expectedVersion = z.number().int().min(1).optional();

/** What a task's title may be, everywhere it is entered. */
export const taskTitle = z.string().trim().min(1).max(200);

/** One row as the board shows it. */
export const taskRow = z.object({
  id: z.uuid(),
  title: z.string(),
  /** When it was completed (ISO), or null while it is open. */
  doneAt: z.iso.datetime().nullable(),
  /** Whether this caller may complete, reopen or remove it. */
  canEdit: z.boolean(),
  /** Goes up by one with every change; sent back as `expectedVersion`. */
  version: z.number().int(),
});

const taskSection = z.object({
  /** Every task in the section, including rows past `limit`. */
  count: z.number().int().min(0),
  tasks: z.array(taskRow),
});

/** The board: what the Tasks screen renders, already split, sorted and counted. */
export const tasksBoard = defineOperation({
  name: "tasks.board",
  title: "Your tasks",
  kind: "read",
  openWorld: false,
  access: "user",
  input: z.object({
    /** Rows per section; the counts cover every task. */
    limit: z.number().int().min(1).max(100).default(50),
  }),
  output: z.object({ open: taskSection, done: taskSection }),
});

export const createTask = defineOperation({
  name: "tasks.create",
  title: "Add a task",
  kind: "create",
  openWorld: false,
  access: "user",
  offline: "queue",
  input: z.object({
    title: taskTitle,
    /** Made by the app, so a task can be completed before it was ever sent. */
    id: z.uuid().optional(),
  }),
  output: taskRow,
  errors: { task_exists: "That task was already added. Refresh your list." },
  invalidates: [tasksBoard],
});

/** Defined before `completeTask`, whose inverse it is (and the other way round). */
export const reopenTask = defineOperation({
  name: "tasks.reopen",
  title: "Reopen a task",
  description: "Mark one of the person's completed tasks as not done yet. Reopening an open task changes nothing. Can be undone.",
  kind: "update",
  openWorld: false,
  access: "user",
  surfaces: ["assistant"],
  undoable: true,
  offline: "queue",
  input: z.object({ id: z.uuid(), expectedVersion }),
  output: taskRow,
  errors: { task_not_found: TASK_NOT_FOUND, task_changed: TASK_CHANGED },
  invalidates: [tasksBoard],
});

export const completeTask = defineOperation({
  name: "tasks.complete",
  title: "Complete a task",
  description: "Mark one of the person's open tasks as done. Completing a done task changes nothing. Can be undone.",
  kind: "update",
  openWorld: false,
  access: "user",
  surfaces: ["assistant"],
  undoable: true,
  offline: "queue",
  input: z.object({ id: z.uuid(), expectedVersion }),
  output: taskRow,
  errors: { task_not_found: TASK_NOT_FOUND, task_changed: TASK_CHANGED },
  invalidates: [tasksBoard],
});

export const removeTask = defineOperation({
  name: "tasks.remove",
  title: "Remove a task",
  description:
    "Delete one of the person's tasks for good. Asked from outside the app, it waits for the person to approve it in the app.",
  kind: "delete",
  openWorld: false,
  access: "user",
  surfaces: ["assistant"],
  confirm: "outside-app",
  input: z.object({ id: z.uuid() }),
  output: z.object({ id: z.uuid(), removed: z.boolean() }),
  errors: { task_not_found: TASK_NOT_FOUND },
  invalidates: [tasksBoard],
});

/**
 * An action: it runs `tasks.create` once per title with `ctx.run`, each in its
 * own transaction with a key derived from this call's, so a repeat replays the
 * tasks it already made. The titles come from the app, in its language.
 */
export const addSampleTasks = defineOperation({
  name: "tasks.addSamples",
  title: "Add sample tasks",
  kind: "create",
  action: true,
  openWorld: false,
  access: "user",
  input: z.object({ titles: z.array(taskTitle).length(3) }),
  output: z.object({ tasks: z.array(taskRow) }),
  invalidates: [tasksBoard],
});
