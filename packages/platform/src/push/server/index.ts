import type { OpsAdapter, OpsIdentity } from "@mrmeg/ops/server";
import { notificationKinds, type AnyNotification } from "../kinds";
import { apnsFromEnv, appleEffects, type AppleOptions } from "./apns";
import { pushHandlers } from "./handlers";
import { install, status, tableNames, uninstall, type PlacementOptions } from "./install";
import { notifyEffects, type ExpoOptions } from "./notify";

export { install, status, uninstall, type PlacementOptions } from "./install";
export { apnsFromEnv, createApnsAuthToken, createApnsHttp2Transport } from "./apns";
export type { ApnsCredentials, ApnsRequest, ApnsTransport, AppleOptions } from "./apns";
export { inQuietHours } from "./quietHours";
export { renderNotification } from "../kinds";
export type { NotifyInput, ExpoOptions } from "./notify";

export interface PushServerOptions<Db> extends PlacementOptions {
  adapter: OpsAdapter<Db>;
  kinds: readonly AnyNotification[];
  expo?: ExpoOptions;
  apple?: AppleOptions;
}

export function createPushServer<Db, Id extends OpsIdentity = OpsIdentity>({
  adapter,
  kinds,
  expo,
  apple,
  ...placement
}: PushServerOptions<Db>) {
  const registry = notificationKinds(kinds);
  const tables = tableNames(placement);
  const { notify, deliverExpo, checkReceipts } = notifyEffects(adapter, tables, registry, {
    accessToken: process.env.EXPO_ACCESS_TOKEN,
    ...expo,
  });
  const { liveActivity, widgets } = appleEffects(adapter, tables, { credentials: apnsFromEnv(process.env), ...apple });
  return {
    operations: pushHandlers<Db, Id>(tables, registry),
    effects: [notify, deliverExpo, checkReceipts, liveActivity.start, liveActivity.update, liveActivity.end, widgets.reload] as const,
    notify,
    liveActivity,
    widgets,
    install: () => install(adapter, placement),
    status: () => status(adapter, placement),
    uninstall: () => uninstall(adapter, placement),
  };
}
