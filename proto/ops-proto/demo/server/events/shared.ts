/** Plain functions taking ctx: how handlers share logic (never by running another operation). */
import { eq } from "drizzle-orm";

import type { Tx } from "../db/adapter.ts";
import { events } from "../db/schema.ts";

type EventRow = typeof events.$inferSelect;

export async function loadEvent(ctx: { db: Tx }, id: string): Promise<EventRow | null> {
  const [row] = await ctx.db.select().from(events).where(eq(events.id, id));
  return row ?? null;
}

/** The whole row plus derived fields; the contract's output schema decides what leaves the server. */
export function toEvent(row: EventRow) {
  return { ...row, startsAt: row.startsAt.toISOString(), seatsLeft: row.capacity - row.sold };
}

export async function eventVersion(db: Tx, id: string): Promise<number | null> {
  const [row] = await db.select({ version: events.version }).from(events).where(eq(events.id, id));
  return row?.version ?? null;
}
