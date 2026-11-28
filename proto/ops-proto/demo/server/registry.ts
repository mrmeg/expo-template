import type { Effect, Implementation, OpsAdapter, RuntimeOptions } from "@mrmeg/ops/server";

import type { Tx } from "./db/adapter.ts";
import { checkoutHandler, recordPaymentHandler } from "./events/checkout.ts";
import { notifyAttendees } from "./events/effects.ts";
import { getEventHandler, listEventsHandler } from "./events/read.ts";
import { eventVersion } from "./events/shared.ts";
import { cancelEventHandler, createEventHandler, updateEventHandler } from "./events/write.ts";
import { createRuntime, type AppIdentity } from "./ops.ts";

export const operations = [
  listEventsHandler,
  getEventHandler,
  createEventHandler,
  updateEventHandler,
  cancelEventHandler,
  checkoutHandler,
  recordPaymentHandler,
];

export const effects = [notifyAttendees];

export function createAppRuntime(
  adapter: OpsAdapter<Tx>,
  options: Partial<Omit<RuntimeOptions<Tx, AppIdentity>, "adapter">> & {
    extraOperations?: readonly Implementation<any, Tx, AppIdentity>[];
    extraEffects?: readonly Effect<any>[];
  } = {},
) {
  const { extraOperations = [], extraEffects = [], ...rest } = options;
  return createRuntime({
    adapter,
    operations: [...operations, ...extraOperations],
    effects: [...effects, ...extraEffects],
    versions: { events: eventVersion },
    ...rest,
  });
}
