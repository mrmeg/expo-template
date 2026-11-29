import { and, asc, count, desc, eq, isNotNull, isNull } from "drizzle-orm";

import { tasksBoard } from "@/core/tasks/operations";
import { tasks } from "@/server/db/schema";
import { implement } from "@/server/ops/ops";

import { toTaskRow } from "./shared";

/**
 * The board, as the screen renders it: open tasks oldest first, done tasks
 * most recently completed first, each section counted in full and listed up
 * to `limit` rows.
 */
export const tasksBoardHandler = implement(tasksBoard, async (input, ctx) => {
  const subject = ctx.identity.subject;
  const mine = eq(tasks.ownerId, subject);
  const open = and(mine, isNull(tasks.doneAt));
  const done = and(mine, isNotNull(tasks.doneAt));

  const [openRows, doneRows, [openCount], [doneCount]] = await Promise.all([
    ctx.db.select().from(tasks).where(open).orderBy(asc(tasks.createdAt), asc(tasks.id)).limit(input.limit),
    ctx.db.select().from(tasks).where(done).orderBy(desc(tasks.doneAt), desc(tasks.id)).limit(input.limit),
    ctx.db.select({ value: count() }).from(tasks).where(open),
    ctx.db.select({ value: count() }).from(tasks).where(done),
  ]);

  return {
    open: { count: openCount?.value ?? 0, tasks: openRows.map((row) => toTaskRow(row, subject)) },
    done: { count: doneCount?.value ?? 0, tasks: doneRows.map((row) => toTaskRow(row, subject)) },
  };
});
