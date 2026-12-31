import { useEffect } from "react";

import type { ScreenName } from "@/core/analytics/events";

import { track } from "./index";

/** Report `screen_viewed` once each time the screen mounts. */
export function useScreenViewed(screen: ScreenName): void {
  useEffect(() => track("screen_viewed", { screen }), [screen]);
}
