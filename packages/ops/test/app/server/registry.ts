import type { Effect, Implementation, OpsAdapter, RuntimeOptions } from "@mrmeg/ops/server";

import type { Tx } from "./db/adapter";
import { checkoutHandler, recordPaymentHandler } from "./events/checkout";
import { notifyAttendees } from "./events/effects";
import { getEventHandler, listEventsHandler } from "./events/read";
import { eventVersion } from "./events/shared";
import { cancelEventHandler, createEventHandler, updateEventHandler } from "./events/write";
import { createRuntime, type AppIdentity } from "./ops";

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
