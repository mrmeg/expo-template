/**
 * The decisions behind web document scrolling, without the browser: where the
 * page goes when the focused screen changes, which scroll events count as the
 * visitor's, and when the phone top bar may slide. Framework-free; the hook in
 * `client/features/navigation/webPageScroll.ts` wires it to `window` and to
 * expo-router, and `__tests__/pageScroll.test.ts` drives it with a fake page.
 */

import {
  createScrollMemory,
  forgetRemovedRoutes,
  rememberScroll,
  scrollTargetFor,
  type ScrollRoute,
} from "./scrollMemory";
import { INITIAL_TOP_BAR_STATE, nextTopBarState, revealTopBar, type TopBarScrollState } from "./topBarAutoHide";

/** A pathname as the router and `location.pathname` both spell it: decoded, no trailing slash. */
export function normalizePath(path: string): string {
  let decoded = path;
  try {
    decoded = decodeURI(path);
  } catch {
    // A malformed escape: compare it as written.
  }
  return decoded.length > 1 && decoded.endsWith("/") ? decoded.slice(0, -1) : decoded;
}

export function samePath(a: string, b: string): boolean {
  return normalizePath(a) === normalizePath(b);
}

/**
 * A `popstate` that is a browser history traversal (back, forward, a swipe)
 * names the path the router is about to show. One that names the path already
 * focused is the tail of the app's own navigation: `router.back()` updates the
 * navigation state first and calls `history.go(-1)` after, so its `popstate`
 * arrives once the screen has already changed, and must not count.
 */
export function traversalFromPopState(locationPath: string, focusedPath: string | null): string | null {
  if (focusedPath !== null && samePath(locationPath, focusedPath)) return null;
  return normalizePath(locationPath);
}

/**
 * What a change of focused route means for the page:
 * - `first`: the app's first screen; nothing to put back.
 * - `none`: the same screen and path (a query-only change, a re-render).
 * - `screen`: another screen is focused.
 * - `path`: the same route key shows another path (`router.navigate`
 *   between two params of one dynamic route reuses the key).
 */
export type RouteChange = "first" | "none" | "screen" | "path";

export function classifyRouteChange(previous: ScrollRoute | null, next: ScrollRoute): RouteChange {
  if (!previous) return "first";
  if (previous.key !== next.key) return "screen";
  return samePath(previous.path, next.path) ? "none" : "path";
}

/** The inline styles and attribute that tell whether something holds the page still. */
export interface PageHoldSnapshot {
  /** `document.documentElement.style.overflow` (the kit's `lockWebDocumentScroll`). */
  rootOverflow: string;
  /** `document.body.style.overflow`. */
  bodyOverflow: string;
  /** `document.body.style.position` (`@expo/ui`'s BottomSheet pins body with `fixed`). */
  bodyPosition: string;
  /** `body[data-scroll-locked]` (Radix's dialogs, through react-remove-scroll). */
  bodyScrollLocked: boolean;
}

/**
 * True while an overlay holds the page: locked, or pinned with `position:
 * fixed` (which reads `scrollY` as 0 until it lets go and scrolls back). Scroll
 * events then are the lock's, not the visitor's.
 */
export function isPageHeld(snapshot: PageHoldSnapshot): boolean {
  return (
    snapshot.rootOverflow === "hidden" ||
    snapshot.bodyOverflow === "hidden" ||
    snapshot.bodyPosition === "fixed" ||
    snapshot.bodyScrollLocked
  );
}

export interface PageScrollOptions {
  /** Slide the top bar away on scroll down (phone-width overlay mode only). */
  autoHideTopBar: boolean;
  /** Keep the top bar shown: the drawer is open. */
  pinned: boolean;
  /** Within this distance of the top the bar always shows: its own height. */
  revealZone: number;
}

/** What the controller needs from the page. */
export interface PageScrollEnvironment {
  scrollY(): number;
  maxScrollY(): number;
  setTopBarHidden(hidden: boolean): void;
  /** Something holds the page still ({@link isPageHeld}). */
  held(): boolean;
  /**
   * Puts the page at `target`, following a screen that is still growing. Calls
   * `done` once when it lands, gives up, or the visitor takes over (possibly
   * before returning); returns a cancel that does not call `done`.
   */
  restore(target: number, done: () => void): () => void;
  /**
   * Calls `released` once, as soon as nothing holds the page any more;
   * returns a cancel.
   */
  whenReleased(released: () => void): () => void;
}

export interface PageScrollController {
  /** A scroll event: remember where the focused screen is. */
  scrolled(): void;
  /** Once per frame after scrolling: slide the top bar or bring it back. */
  decideTopBar(): void;
  /** A `popstate`, with `location.pathname` at that moment. */
  popState(locationPath: string): void;
  /** The focused route changed (`liveKeys`: every route key still in the navigator). */
  routeChanged(route: ScrollRoute, liveKeys: ReadonlySet<string>): void;
  setOptions(options: PageScrollOptions): void;
  /** Stops a pending restore, and the wait for a hold to let go. */
  dispose(): void;
}

export function createPageScrollController(
  env: PageScrollEnvironment,
  initialOptions: PageScrollOptions,
): PageScrollController {
  const memory = createScrollMemory();
  let options = initialOptions;
  let route: ScrollRoute | null = null;
  let topBar: TopBarScrollState = INITIAL_TOP_BAR_STATE;
  let traversalPath: string | null = null;
  let restoring = false;
  let cancelRestore = () => {};

  /** Shows the bar and measures the next scroll from where the page is now. */
  const anchor = () => {
    topBar = revealTopBar(env.scrollY(), env.maxScrollY());
    env.setTopBarHidden(false);
  };

  // While a restore runs, or an overlay holds the page, the page moves for
  // reasons that are not the visitor's: record nothing, decide nothing.
  const quiet = () => restoring || env.held();

  /** Shows the bar without measuring: under a hold the offset may read 0 (a pinned body). */
  const showBar = () => {
    topBar = { ...topBar, hidden: false };
    env.setTopBarHidden(false);
  };

  /** Puts the page at `target`, quiet until it lands. */
  const restoreNow = (target: number) => {
    restoring = true;
    let finished = false;
    const cancel = env.restore(target, () => {
      finished = true;
      restoring = false;
      anchor();
    });
    cancelRestore = () => {
      cancel();
      restoring = false;
    };
    if (!finished) anchor();
  };

  /**
   * The route changed while an overlay holds the page (an action in it closed
   * it and navigated at once). The target is applied now, which works under a
   * lock that leaves the page scrollable by script (the kit's, and Radix's,
   * which outlives its dialog's close by the fade-out), and again once the
   * hold lets go: a pinned body (`@expo/ui`'s BottomSheet) scrolls back to
   * where it was pinned as it lets go, and must not win. Quiet until then, so
   * that scroll is neither recorded for the new screen nor allowed to move the
   * top bar. The next route change, or `dispose`, gives up the wait.
   */
  const restoreAfterHold = (target: number) => {
    restoring = true;
    const cancelNow = env.restore(target, () => {});
    const cancelWait = env.whenReleased(() => {
      cancelNow();
      restoreNow(target);
    });
    cancelRestore = () => {
      cancelNow();
      cancelWait();
      restoring = false;
    };
    showBar();
  };

  return {
    scrolled() {
      if (!route || quiet()) return;
      rememberScroll(memory, route, env.scrollY());
    },

    decideTopBar() {
      if (quiet()) return;
      if (!options.autoHideTopBar || options.pinned) {
        // Keep the anchor current, so the first scroll after auto-hide
        // switches on is measured from here, not from where it last ran.
        topBar = revealTopBar(env.scrollY(), env.maxScrollY());
        return;
      }
      const next = nextTopBarState(topBar, {
        scrollY: env.scrollY(),
        maxScrollY: env.maxScrollY(),
        revealZone: options.revealZone,
        pinned: options.pinned,
      });
      if (next.hidden !== topBar.hidden) env.setTopBarHidden(next.hidden);
      topBar = next;
    },

    popState(locationPath) {
      traversalPath = traversalFromPopState(locationPath, route?.path ?? null);
    },

    routeChanged(next, liveKeys) {
      const change = classifyRouteChange(route, next);
      route = next;
      const traversal = traversalPath !== null && samePath(traversalPath, next.path);
      traversalPath = null;
      if (change === "none") return;
      if (change === "first") {
        // Nothing to put back: with `history.scrollRestoration = "manual"`,
        // a reload opens at the top. Measure from wherever the page is.
        if (!quiet()) anchor();
        return;
      }

      forgetRemovedRoutes(memory, liveKeys);
      let target: number;
      if (change === "screen") {
        target = scrollTargetFor(memory, next, { traversal });
      } else {
        // Same key, new path: the key's offset belongs to the old path, so
        // only a traversal looks the new path up, and the key's entry now
        // stands for the new path (a later return by key must not get the old
        // path's offset when the new path is left before any scroll records it).
        target = traversal ? (memory.byPath.get(next.path) ?? 0) : 0;
        memory.byKey.set(next.key, target);
      }

      cancelRestore();
      if (env.held()) restoreAfterHold(target);
      else restoreNow(target);
    },

    setOptions(nextOptions) {
      options = nextOptions;
      // Whatever changed (overlay mode on or off, the drawer opening or
      // closing, the bar's height), the bar shows and the next scroll is
      // measured from here. Under a hold the offset may read 0 (a pinned
      // body), so only the bar changes then.
      if (quiet()) showBar();
      else anchor();
    },

    dispose() {
      cancelRestore();
    },
  };
}
