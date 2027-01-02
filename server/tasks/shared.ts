/**
 * Plain functions taking `ctx`: how the tasks handlers share logic (a handler
 * never runs another operation).
 */
import { and, eq } from "drizzle-orm";

import type { TaskRow } from "@/server/db/schema";
import { tasks } from "@/server/db/schema";
import type { AppIdentity, Tx } from "@/server/ops/ops";

/**
 * The caller's own task, or null. Another person's task is null too: the
 * caller is told it does not exist, never that it belongs to someone else.
 */
export async function loadOwnTask(ctx: { db: Tx; identity: AppIdentity }, id: string): Promise<TaskRow | null> {
  const [row] = await ctx.db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.ownerId, ctx.identity.subject)));
  return row ?? null;
}

/** A row as the board shows it; the definition's output strips the rest. */
export function toTaskRow(row: TaskRow, subject: string) {
  return {
    id: row.id,
    title: row.title,
    doneAt: row.doneAt ? row.doneAt.toISOString() : null,
    canEdit: row.ownerId === subject,
    version: row.version,
  };
}

/** The undo guard's current version of a task, or null once it is gone. */
export async function taskVersion(db: Tx, id: string): Promise<number | null> {
  const [row] = await db.select({ version: tasks.version }).from(tasks).where(eq(tasks.id, id));
  return row?.version ?? null;
}
