import { asc, eq } from "drizzle-orm";

import { getEvent, listEvents } from "../../core/events/definitions";
import { events } from "../db/schema";
import { implement } from "../ops";
import { loadEvent, toEvent } from "./shared";

export const listEventsHandler = implement(listEvents, async (input, ctx) => {
  const rows = await ctx.db
    .select()
    .from(events)
    .where(eq(events.status, "scheduled"))
    .orderBy(asc(events.startsAt))
    .limit(input.limit);
  return { events: rows.map(toEvent) };
});

export const getEventHandler = implement(getEvent, async (input, ctx) => {
  const row = await loadEvent(ctx, input.id);
  if (!row) throw ctx.refuse("event_not_found");
  return toEvent(row);
});
