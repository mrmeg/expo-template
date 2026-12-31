/**
 * The board with the writes that wait on this device laid over it. The cached
 * board stays what the server last said, so a write that is refused or
 * discarded needs no undoing, and laying one over a board that has it already
 * changes nothing. Pure (`ops/client-logic-imports`).
 */
import { completeTask, createTask, reopenTask } from "@/core/tasks/operations";

import { withNextVersion, withTaskDone, type TasksBoard } from "./board";

export interface WaitingWrite {
  readonly name: string;
  readonly input: unknown;
  readonly createdAt: string;
}

const has = (board: TasksBoard, id: string) => [...board.open.tasks, ...board.done.tasks].some((task) => task.id === id);

/** `waiting` holds the ids of the tasks with a write still to be sent. */
export function withWaitingWrites(board: TasksBoard, writes: readonly WaitingWrite[]): { board: TasksBoard; waiting: ReadonlySet<string> } {
  const waiting = new Set<string>();
  let result = board;
  for (const { name, input, createdAt } of writes) {
    const { id, title } = input as { id?: string; title?: string };
    if (!id) continue;
    if (name === createTask.name) {
      waiting.add(id);
      if (has(result, id)) continue;
      const task = { id, title: (title ?? "").trim(), doneAt: null, canEdit: true, version: 1 };
      result = { ...result, open: { count: result.open.count + 1, tasks: [...result.open.tasks, task] } };
    } else if (name === completeTask.name || name === reopenTask.name) {
      if (!has(result, id)) continue;
      waiting.add(id);
      const moved = withTaskDone(result, id, name === completeTask.name ? createdAt : null);
      // The server counts a version per change, and the next queued change must expect it.
      if (moved !== result) result = withNextVersion(moved, id);
    }
  }
  return { board: result, waiting };
}
