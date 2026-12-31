import { useEffect } from "react";
import { usePathname, useSegments } from "expo-router";
import { closeFloatingOverlays } from "@mrmeg/expo-ui/lib";
import { trackRoute } from "@/client/lib/analytics";
import { routePattern } from "@/client/lib/analytics/routePattern";
import { recordPathname } from "@/client/lib/clientNavigation";

/**
 * Feeds the current pathname to `client/lib/clientNavigation.ts`, which lets a
 * screen tell "the visitor arrived here" (must render exactly what the exported
 * HTML shell did) from "the visitor navigated here" (free to defer expensive
 * work), closes the menus, popovers and dialogs the last screen left open, and
 * reports the route's pattern to analytics.
 *
 * Its own component, rendering nothing, for one reason: `usePathname()`
 * subscribes to expo-router's route store, so calling it in `RootLayoutContent`
 * would re-render every provider in that file — `ThemeProvider`'s inline `value`
 * object included — on every navigation. Isolated in a childless leaf, a
 * navigation re-renders this and nothing else.
 *
 * The render-body `recordPathname()` call is load-bearing, not a shortcut: it is
 * what guarantees the entry pathname is recorded before any leaf screen renders,
 * including a late selective-hydration pass. The effect only latches the
 * "we have navigated away" half. See clientNavigation.ts for why the previous
 * effect-only version was wrong.
 */
export function RouteIdentityObserver() {
  const pathname = usePathname();
  const pattern = routePattern(useSegments());

  // Idempotent, first-write-wins: safe to call on every render, and the only
  // placement that beats a late-hydrating leaf.
  recordPathname(pathname);

  useEffect(() => {
    recordPathname(pathname);
    // An open menu, popover or dialog is drawn above every screen: it goes with
    // the screen that opened it. Query changes keep it open, so a filter menu can
    // write to the address.
    closeFloatingOverlays({ dialogs: true });
  }, [pathname]);

  // By address, so the next `/looks/[id]` is another view; the address itself can
  // carry a token and is never reported.
  useEffect(() => trackRoute(pattern), [pathname, pattern]);

  return null;
}
