/**
 * Push notifications on the server (`@mrmeg/expo-platform/push/server`): the
 * seven `push.*` operations and the effects that send. A handler queues
 * `push.notify`, so a notification goes out only if its write commits:
 *
 *   ctx.effects.enqueue(push.notify, { kind: taskCompletedNotification.kind, to, data });
 *
 * A handler needs the effect at module scope, before any database is known, so
 * the adapter is looked up per delivery: `createAppRuntime` names it, the same
 * one the operations use. `bun run db:install` creates the `platform_*` tables.
 *
 * Without the Apple keys (`APNS_*`) the Live Activity and widget effects are
 * refused for good with a reason; ordinary notifications go through Expo and
 * need no key here (`EXPO_ACCESS_TOKEN` only if the Expo project demands one).
 */
import { createPushServer } from "@mrmeg/expo-platform/push/server";
import type { OpsAdapter } from "@mrmeg/ops/server";

import { notificationKinds } from "@/core/notifications/kinds";
import type { AppIdentity, Tx } from "@/server/ops/ops";

/** Where deliveries read tokens and how they reach Expo. Database suites replace `fetch`. */
export const pushTarget: { adapter: OpsAdapter<Tx> | null; fetch: typeof fetch } = {
  adapter: null,
  fetch: ((input, init) => fetch(input, init)) as typeof fetch,
};

const adapter: OpsAdapter<Tx> = {
  transaction(mode, run) {
    if (!pushTarget.adapter) throw new Error("push has no database: createAppRuntime was not called");
    return pushTarget.adapter.transaction(mode, run);
  },
};

export const push = createPushServer<Tx, AppIdentity>({
  adapter,
  kinds: notificationKinds,
  expo: { fetch: ((input, init) => pushTarget.fetch(input, init)) as typeof fetch },
});
