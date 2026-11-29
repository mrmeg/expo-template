import { eq, sql } from "drizzle-orm";

import { isOpError } from "@mrmeg/ops";

import { checkout, getEvent, recordPayment } from "../../core/events/definitions";
import { eventPayments, events } from "../db/schema";
import { implement } from "../ops";
import { payments } from "../services";
import { loadEvent } from "./shared";

export const recordPaymentHandler = implement(recordPayment, async (input, ctx) => {
  const row = await loadEvent(ctx, input.eventId);
  if (!row) throw ctx.refuse("event_not_found");
  if (row.status === "cancelled") throw ctx.refuse("event_cancelled");
  if (row.capacity - row.sold < input.quantity) throw ctx.refuse("sold_out");
  await ctx.db
    .update(events)
    .set({ sold: sql`${events.sold} + ${input.quantity}`, version: sql`${events.version} + 1` })
    .where(eq(events.id, input.eventId));
  const [payment] = await ctx.db
    .insert(eventPayments)
    .values({ eventId: input.eventId, userId: ctx.identity.subject, quantity: input.quantity, amountCents: input.amountCents, chargeId: input.chargeId })
    .returning({ id: eventPayments.id });
  return { paymentId: payment!.id };
});

export const checkoutHandler = implement(checkout, async (input, ctx) => {
  const event = await ctx.run(getEvent, { id: input.eventId });
  if (event.status === "cancelled") throw ctx.refuse("event_cancelled");
  if (event.seatsLeft < input.quantity) throw ctx.refuse("sold_out");
  const amountCents = event.priceCents * input.quantity;
  const charged = await payments.charge({
    amountCents,
    customer: ctx.identity.subject,
    idempotencyKey: ctx.idempotencyKey ?? ctx.journalId,
  });
  if (!charged.ok) throw ctx.refuse("payment_declined");
  try {
    const { paymentId } = await ctx.run(recordPayment, {
      eventId: input.eventId,
      quantity: input.quantity,
      chargeId: charged.charge.id,
      amountCents,
    });
    return { paymentId, chargeId: charged.charge.id, amountCents, quantity: input.quantity };
  } catch (error) {
    // The seats went between the check and the record: give the money back.
    if (isOpError(error) && (error.code === "sold_out" || error.code === "event_cancelled")) {
      await payments.refund(charged.charge.id);
    }
    throw error;
  }
});
