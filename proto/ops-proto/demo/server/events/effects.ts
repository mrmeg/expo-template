import * as z from "zod";

import { defineEffect } from "@mrmeg/ops/server";

import { notifier } from "../services.ts";

export const notifyAttendees = defineEffect({
  name: "events.notifyAttendees",
  input: z.object({ eventId: z.uuid(), reason: z.string().nullable() }),
  // The outbox row id is the provider's idempotency key: a redelivery sends nothing twice.
  handler: async (input, meta) => notifier.send({ key: meta.id, eventId: input.eventId, reason: input.reason }),
});
