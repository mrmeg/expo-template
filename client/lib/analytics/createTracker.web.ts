import { createWebTracker } from "@mrmeg/expo-analytics/web";

import type { ClientEvents } from "@/core/analytics/events";

import type { AppTracker } from "./lazyTracker";
import { trackerOptions } from "./transport";

/** Cookieless; page views come from the browser's history. */
export function createAppTracker(): AppTracker {
  const tracker = createWebTracker<ClientEvents>(trackerOptions(() => tracker.setEnabled(false)));
  return tracker;
}
