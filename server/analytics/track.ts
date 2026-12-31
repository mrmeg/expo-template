/**
 * How a handler counts what it did: `track(ctx, "task_completed", { task_id })`.
 *
 * The event goes through the outbox, so it is delivered only if the handler's
 * transaction commits. Delivery is at least once; the outbox row's id is the
 * event's id, and the analytics table drops a second copy of it.
 */
import * as z from "zod";

import { defineEffect, type Caller, type Effects } from "@mrmeg/ops/server";

import type { ServerEvents } from "@/core/analytics/events";

import { getAnalyticsServer } from "./server";

/** Where events are delivered. The database suites replace `server` with one over their own schema. */
export const analyticsTarget = {
  server: () => getAnalyticsServer(),
};

/**
 * Deliveries before an event is given up. The waits double from a second and
 * reach their hour at the thirteenth, so this is about a day: long enough to run
 * a forgotten `bun run db:install`. The package's default, 8, is two minutes.
 */
export const TRACK_MAX_ATTEMPTS = 36;

export const analyticsTrack = defineEffect({
  name: "analytics.track",
  maxAttempts: TRACK_MAX_ATTEMPTS,
  input: z.object({
    name: z.string(),
    userId: z.string().nullable(),
    properties: z.record(z.string(), z.unknown()),
    /** When it happened: a delivery may come much later. */
    occurredAt: z.iso.datetime(),
  }),
  handler: async (input, meta) => {
    // A database error throws, and the outbox tries again.
    await analyticsTarget.server()?.track({
      id: meta.id,
      name: input.name,
      userId: input.userId,
      props: input.properties,
      ts: input.occurredAt,
    });
  },
});

/** The parts of a handler's `ctx` an event needs. */
export interface TrackContext {
  readonly identity: { readonly subject: string } | null;
  readonly caller: Caller;
  readonly effects: Effects;
  now(): Date;
}

/** Queue a domain event with the caller's user id and `surface`. */
export function track<Name extends keyof ServerEvents>(
  ctx: TrackContext,
  name: Name,
  properties: ServerEvents[Name],
): void {
  ctx.effects.enqueue(analyticsTrack, {
    name,
    userId: ctx.identity?.subject ?? null,
    properties: { ...properties, surface: ctx.caller.surface },
    occurredAt: ctx.now().toISOString(),
  });
}
