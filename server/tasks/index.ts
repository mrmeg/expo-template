/** The tasks domain's implementations and effects, for `server/ops/registry.ts`. */
import { taskCompleted } from "./effects";
import { tasksBoardHandler } from "./read";
import { taskVersion } from "./shared";
import {
  addSampleTasksHandler,
  completeTaskHandler,
  createTaskHandler,
  removeTaskHandler,
  reopenTaskHandler,
} from "./write";

export const tasksOperations = [
  tasksBoardHandler,
  createTaskHandler,
  completeTaskHandler,
  reopenTaskHandler,
  removeTaskHandler,
  addSampleTasksHandler,
];

export const tasksEffects = [taskCompleted];

/** Undo guards: the current version of a task. */
export const tasksVersions = { tasks: taskVersion };
