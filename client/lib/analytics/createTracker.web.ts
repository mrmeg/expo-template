import { createWebTracker } from "@mrmeg/expo-analytics/web";

import type { ClientEvents } from "@/core/analytics/events";

import type { AppTracker, LoadContext } from "./lazyTracker";
import { trackerOptions } from "./transport";

/**
 * Cookieless. An address can carry a token (`/invite/abc`), so none is recorded:
 * page views are the route patterns the app reports (`trackRoute`), not the
 * browser's history, and the landing path, the one address the tracker still
 * reads by itself, becomes the pattern of the route the visitor landed on.
 */
export function createAppTracker({ landingRoute, owner }: LoadContext): AppTracker {
  const tracker = createWebTracker<ClientEvents>({
    ...trackerOptions(() => tracker.setEnabled(false), owner),
    autoPageviews: false,
    sanitizePath: () => landingRoute,
  });
  return tracker;
}
