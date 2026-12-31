/**
 * What the "Couldn't sync" list knows about each operation that may wait on the
 * device (`offline: "queue"`): one entry per operation, which is also the list
 * the queue sends from. Pure, so plain tests cover it.
 */
import type { AnyOperation } from "@mrmeg/ops";

import { completeTask, createTask, reopenTask } from "@/core/tasks/operations";
import type { TasksBoard } from "@/client/logic/tasks/board";

/** What is on the device to describe a write with. */
export interface WriteContext {
  readonly board: TasksBoard | undefined;
}

interface WriteEntry {
  readonly operation: AnyOperation;
  /** What the person entered or changed, in their words; null when the device no longer knows. */
  readonly describe: (input: never, context: WriteContext) => string | null;
  /** The one text a person may correct before sending it again. Leave it out when there is nothing to correct. */
  readonly editable?: { readonly read: (input: never) => string; readonly write: (input: never, text: string) => unknown };
  /** Another input for Retry, when the same one would be refused again. */
  readonly refresh?: (input: never, code: string, context: WriteContext) => unknown;
}

type TaskChange = { id: string; expectedVersion?: number };

const findTask = (id: string, { board }: WriteContext) =>
  [...(board?.open.tasks ?? []), ...(board?.done.tasks ?? [])].find((task) => task.id === id);

const changeOfTask = {
  describe: ({ id }: TaskChange, context: WriteContext) => findTask(id, context)?.title ?? null,
  /** The person has seen the task as it is now, and still wants this. */
  refresh: (input: TaskChange, code: string, context: WriteContext) => {
    const task = findTask(input.id, context);
    return code === "task_changed" && task ? { ...input, expectedVersion: task.version } : undefined;
  },
};

const ENTRIES: readonly WriteEntry[] = [
  {
    operation: createTask,
    describe: ({ title }: { title: string }) => title,
    editable: {
      read: ({ title }: { title: string }) => title,
      write: (input: { title: string }, title: string) => ({ ...input, title }),
    },
  },
  { operation: completeTask, ...changeOfTask },
  { operation: reopenTask, ...changeOfTask },
];

export const QUEUED_OPERATIONS: readonly AnyOperation[] = ENTRIES.map((entry) => entry.operation);

const entryOf = (name: string) => ENTRIES.find((entry) => entry.operation.name === name);

/** The key of the operation's title in the translations (`offline.operations`). */
export const operationKey = (name: string): string => name.replace(".", "_");

export function describeWrite(write: { name: string; input: unknown }, context: WriteContext): string | null {
  return entryOf(write.name)?.describe(write.input as never, context) ?? null;
}

/** The text to correct, or null when this write has none. */
export function editableText(write: { name: string; input: unknown }): string | null {
  return entryOf(write.name)?.editable?.read(write.input as never) ?? null;
}

export function withText(write: { name: string; input: unknown }, text: string): unknown {
  return entryOf(write.name)?.editable?.write(write.input as never, text) ?? write.input;
}

/** The input Retry must send instead of the refused one, or undefined to send the same again. */
export function refreshedInput(write: { name: string; input: unknown; error: { code: string } }, context: WriteContext): unknown {
  return entryOf(write.name)?.refresh?.(write.input as never, write.error.code, context);
}
