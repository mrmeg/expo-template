/**
 * Event operations, as definitions. No server imports: the app, the server and
 * the assistant tool list all import this file.
 */
import * as z from "zod";

import { defineOperation } from "@mrmeg/ops";

const notFound = "That event no longer exists. Refresh the list.";

export const eventSummary = z.object({
  id: z.uuid(),
  title: z.string(),
  startsAt: z.iso.datetime(),
  status: z.enum(["scheduled", "cancelled"]),
  seatsLeft: z.number().int(),
  priceCents: z.number().int(),
});

/** The fields a caller may see. The table has more (internal notes); the server strips them. */
export const event = eventSummary.extend({
  ownerId: z.string(),
  capacity: z.number().int(),
  sold: z.number().int(),
  version: z.number().int(),
});

export const listEvents = defineOperation({
  name: "events.list",
  title: "List upcoming events",
  kind: "read",
  openWorld: false,
  access: "public",
  cache: { maxAge: 60, staleWhileRevalidate: 300 },
  input: z.object({ limit: z.number().int().min(1).max(100).default(20) }),
  output: z.object({ events: z.array(eventSummary) }),
});

export const getEvent = defineOperation({
  name: "events.get",
  title: "Get an event",
  kind: "read",
  openWorld: false,
  access: "user",
  input: z.object({ id: z.uuid() }),
  output: event,
  errors: { event_not_found: notFound },
});

export const createEvent = defineOperation({
  name: "events.create",
  title: "Create an event",
  kind: "create",
  openWorld: false,
  access: "user",
  input: z.object({
    title: z.string().trim().min(1).max(120),
    startsAt: z.iso.datetime(),
    capacity: z.number().int().min(1).max(10_000),
    priceCents: z.number().int().min(0),
  }),
  output: event,
});

export const updateEvent = defineOperation({
  name: "events.update",
  title: "Update an event",
  description: "Change an event's title, start time or capacity. Only the event's organizer can. The change can be undone.",
  kind: "update",
  openWorld: false,
  access: "user",
  surfaces: ["assistant"],
  undoable: true,
  input: z.object({
    id: z.uuid(),
    title: z.string().trim().min(1).max(120).optional(),
    startsAt: z.iso.datetime().optional(),
    capacity: z.number().int().min(1).max(10_000).optional(),
  }),
  output: event,
  errors: {
    event_not_found: notFound,
    event_cancelled: "This event is cancelled, so it can't be changed. Create a new event instead.",
    capacity_below_sold: "More seats are already sold than that. Choose a capacity at least as large as the seats sold.",
  },
});

export const cancelEvent = defineOperation({
  name: "events.cancel",
  title: "Cancel an event",
  description: "Cancel an event and notify everyone who bought a ticket. Only the organizer can. Asked from outside the app, it waits for the organizer to approve it in the app.",
  kind: "update",
  destructive: true,
  confirm: "outside-app",
  openWorld: true,
  access: "user",
  surfaces: ["assistant"],
  input: z.object({ id: z.uuid(), reason: z.string().max(500).optional() }),
  output: event,
  errors: {
    event_not_found: notFound,
    already_cancelled: "This event is already cancelled. Nothing else to do.",
  },
});

export const checkout = defineOperation({
  name: "events.checkout",
  title: "Buy tickets",
  kind: "create",
  action: true,
  tags: ["money"],
  openWorld: true,
  access: "user",
  input: z.object({ eventId: z.uuid(), quantity: z.number().int().min(1).max(10) }),
  output: z.object({ paymentId: z.uuid(), chargeId: z.string(), amountCents: z.number().int(), quantity: z.number().int() }),
  errors: {
    event_not_found: notFound,
    event_cancelled: "This event is cancelled. Pick another event.",
    sold_out: "There aren't enough seats left. Choose fewer tickets or another event.",
    payment_declined: "Your card was declined. Try another card.",
  },
});

/**
 * Internal: only the checkout action runs it (with ctx.run), so it is not
 * served over HTTP or listed as a tool. Its definition lives here all the same,
 * with every other definition.
 */
export const recordPayment = defineOperation({
  name: "events.recordPayment",
  title: "Record a ticket payment",
  kind: "create",
  internal: true,
  openWorld: false,
  access: "user",
  input: z.object({ eventId: z.uuid(), quantity: z.number().int().min(1), chargeId: z.string(), amountCents: z.number().int() }),
  output: z.object({ paymentId: z.uuid() }),
  errors: {
    event_not_found: notFound,
    event_cancelled: "This event is cancelled. Pick another event.",
    sold_out: "There aren't enough seats left. Choose fewer tickets or another event.",
  },
});
