import { createPushClient as createCore, type NotificationsModule, type PushClientOptions } from "./client";

export * from "./exports";

function loadNotifications(): NotificationsModule | null {
  try {
    return require("expo-notifications") as NotificationsModule;
  } catch {
    return null;
  }
}

export function createPushClient(options: PushClientOptions) {
  return createCore({ loadNotifications, ...options });
}
