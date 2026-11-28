import { eq, sql } from "drizzle-orm";

import { inverse } from "@mrmeg/ops/server";

import { cancelEvent, createEvent, updateEvent } from "../../core/events/contracts.ts";
import { events } from "../db/schema.ts";
import { implement } from "../ops.ts";
import { notifyAttendees } from "./effects.ts";
import { loadEvent, toEvent } from "./shared.ts";

export const createEventHandler = implement(createEvent, async (input, ctx) => {
  const [row] = await ctx.db
    .insert(events)
    .values({
      ownerId: ctx.identity.subject,
      title: input.title,
      startsAt: new Date(input.startsAt),
      capacity: input.capacity,
      priceCents: input.priceCents,
      internalNotes: "created through @mrmeg/ops",
    })
    .returning();
  return toEvent(row!);
});

export const updateEventHandler = implement(updateEvent, async (input, ctx) => {
  const before = await loadEvent(ctx, input.id);
  if (!before) throw ctx.refuse("event_not_found");
  if (before.ownerId !== ctx.identity.subject) throw ctx.refuse("forbidden");
  if (before.status === "cancelled") throw ctx.refuse("event_cancelled");
  if (input.capacity !== undefined && input.capacity < before.sold) throw ctx.refuse("capacity_below_sold");
  const [after] = await ctx.db
    .update(events)
    .set({
      title: input.title ?? before.title,
      startsAt: input.startsAt ? new Date(input.startsAt) : before.startsAt,
      capacity: input.capacity ?? before.capacity,
      version: sql`${events.version} + 1`,
    })
    .where(eq(events.id, input.id))
    .returning();
  return {
    result: toEvent(after!),
    // Undo puts the old values back, but only while nothing else has changed the event since.
    inverse: inverse(
      updateEvent,
      { id: before.id, title: before.title, startsAt: before.startsAt.toISOString(), capacity: before.capacity },
      { resource: "events", id: before.id, version: after!.version },
    ),
  };
});

export const cancelEventHandler = implement(cancelEvent, async (input, ctx) => {
  const before = await loadEvent(ctx, input.id);
  if (!before) throw ctx.refuse("event_not_found");
  if (before.ownerId !== ctx.identity.subject) throw ctx.refuse("forbidden");
  if (before.status === "cancelled") throw ctx.refuse("already_cancelled");
  const [after] = await ctx.db
    .update(events)
    .set({ status: "cancelled", version: sql`${events.version} + 1` })
    .where(eq(events.id, input.id))
    .returning();
  ctx.effects.enqueue(notifyAttendees, { eventId: after!.id, reason: input.reason ?? null });
  return toEvent(after!);
});
