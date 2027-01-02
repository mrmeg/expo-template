/**
 * Side effects of the tasks operations, delivered through the outbox after the
 * transaction that queued them commits (at least once: dedupe on `meta.id`).
 */
import * as z from "zod";

import { defineEffect } from "@mrmeg/ops/server";

/** Where the effects report. Tests replace `log` to watch deliveries. */
export const taskEvents = {
  log(message: string, fields: Record<string, unknown>): void {
    console.info(`[tasks] ${message}`, fields);
  },
};

/**
 * Queued by `tasks.complete` when a task goes from open to done. It only logs;
 * a streak counter would hang off it, keyed on `meta.id`. The push is its own
 * effect (`server/push/server.ts`).
 */
export const taskCompleted = defineEffect({
  name: "tasks.completed",
  input: z.object({ taskId: z.uuid(), ownerId: z.string() }),
  handler: async (input, meta) => {
    taskEvents.log("completed", { taskId: input.taskId, ownerId: input.ownerId, delivery: meta.id, attempt: meta.attempt });
  },
});
