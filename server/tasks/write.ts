import { and, eq, sql } from "drizzle-orm";

import type { OutputOf } from "@mrmeg/ops";
import { inverse } from "@mrmeg/ops/server";

import { addSampleTasks, completeTask, createTask, removeTask, reopenTask } from "@/core/tasks/operations";
import { track } from "@/server/analytics/track";
import { tasks } from "@/server/db/schema";
import { implement } from "@/server/ops/ops";

import { taskCompleted } from "./effects";
import { loadOwnTask, toTaskRow } from "./shared";

const RESOURCE = "tasks";

export const createTaskHandler = implement(createTask, async (input, ctx) => {
  const now = ctx.now();
  const [row] = await ctx.db
    .insert(tasks)
    .values({ ...(input.id ? { id: input.id } : {}), ownerId: ctx.identity.subject, title: input.title, createdAt: now, updatedAt: now })
    .onConflictDoNothing({ target: tasks.id })
    .returning();
  if (!row) throw ctx.refuse("task_exists");
  track(ctx, "task_created", { task_id: row.id });
  return toTaskRow(row, ctx.identity.subject);
});

/**
 * Open to done, queueing `tasks.completed`. Its inverse is `tasks.reopen`,
 * guarded by the version this call left, so undo puts it back only while
 * nothing else has changed the task since. Completing a done task changes
 * nothing, and so does undoing that.
 */
export const completeTaskHandler = implement(completeTask, async (input, ctx) => {
  const subject = ctx.identity.subject;
  const before = await loadOwnTask(ctx, input.id);
  if (!before) throw ctx.refuse("task_not_found");
  if (before.doneAt) {
    return {
      result: toTaskRow(before, subject),
      inverse: inverse(completeTask, { id: before.id }, { resource: RESOURCE, id: before.id, version: before.version }),
    };
  }
  // After the check above: a task that is already so needs no refusal.
  if (input.expectedVersion !== undefined && input.expectedVersion !== before.version) throw ctx.refuse("task_changed");
  const now = ctx.now();
  const [after] = await ctx.db
    .update(tasks)
    .set({ doneAt: now, updatedAt: now, version: sql`${tasks.version} + 1` })
    .where(and(eq(tasks.id, before.id), eq(tasks.ownerId, subject)))
    .returning();
  ctx.effects.enqueue(taskCompleted, { taskId: after!.id, ownerId: subject });
  track(ctx, "task_completed", { task_id: after!.id });
  return {
    result: toTaskRow(after!, subject),
    inverse: inverse(reopenTask, { id: after!.id }, { resource: RESOURCE, id: after!.id, version: after!.version }),
  };
});

/** Done to open; the inverse of `tasks.complete`, and undone by it. */
export const reopenTaskHandler = implement(reopenTask, async (input, ctx) => {
  const subject = ctx.identity.subject;
  const before = await loadOwnTask(ctx, input.id);
  if (!before) throw ctx.refuse("task_not_found");
  if (!before.doneAt) {
    return {
      result: toTaskRow(before, subject),
      inverse: inverse(reopenTask, { id: before.id }, { resource: RESOURCE, id: before.id, version: before.version }),
    };
  }
  if (input.expectedVersion !== undefined && input.expectedVersion !== before.version) throw ctx.refuse("task_changed");
  const [after] = await ctx.db
    .update(tasks)
    .set({ doneAt: null, updatedAt: ctx.now(), version: sql`${tasks.version} + 1` })
    .where(and(eq(tasks.id, before.id), eq(tasks.ownerId, subject)))
    .returning();
  track(ctx, "task_reopened", { task_id: after!.id });
  return {
    result: toTaskRow(after!, subject),
    inverse: inverse(completeTask, { id: after!.id }, { resource: RESOURCE, id: after!.id, version: after!.version }),
  };
});

/** For good. From the app it runs at once; from an assistant it waits for approval in the app (`confirm`). */
export const removeTaskHandler = implement(removeTask, async (input, ctx) => {
  const [removed] = await ctx.db
    .delete(tasks)
    .where(and(eq(tasks.id, input.id), eq(tasks.ownerId, ctx.identity.subject)))
    .returning({ id: tasks.id });
  if (!removed) throw ctx.refuse("task_not_found");
  track(ctx, "task_removed", { task_id: removed.id });
  return { id: removed.id, removed: true };
});

/** An action: three `tasks.create` calls, each in its own transaction, replayed on a repeat of this call's key. */
export const addSampleTasksHandler = implement(addSampleTasks, async (input, ctx) => {
  const created: OutputOf<typeof createTask>[] = [];
  for (const title of input.titles) created.push(await ctx.run(createTask, { title }));
  return { tasks: created };
});
