/** The rule itself. Server only. No Request, no Response, no auth code, no validation code. */
import { and, eq } from "drizzle-orm";

import { inverse } from "@mrmeg/ops/server";

import { loadEvent } from "../server/events/shared.ts";
import { implement } from "../server/ops.ts";
import { saveEvent, unsaveEvent } from "./definitions.ts";
import { eventFavorites } from "./table.ts";

export const saveEventHandler = implement(saveEvent, async (input, ctx) => {
  const event = await loadEvent(ctx, input.eventId);
  if (!event) throw ctx.refuse("event_not_found");
  await ctx.db.insert(eventFavorites).values({ userId: ctx.identity.subject, eventId: event.id }).onConflictDoNothing();
  return {
    result: { eventId: event.id, saved: true },
    inverse: inverse(unsaveEvent, { eventId: event.id }, { resource: "events", id: event.id, version: event.version }),
  };
});

export const unsaveEventHandler = implement(unsaveEvent, async (input, ctx) => {
  await ctx.db
    .delete(eventFavorites)
    .where(and(eq(eventFavorites.userId, ctx.identity.subject), eq(eventFavorites.eventId, input.eventId)));
  return { eventId: input.eventId, saved: false };
});
