import { useEffect, useLayoutEffect, useRef } from "react";
import { Platform } from "react-native";
import { usePathname, useRootNavigationState } from "expo-router";

import {
  collectRouteKeys,
  createScrollMemory,
  focusedRouteKey,
  forgetRemovedRoutes,
  rememberScroll,
  scrollTargetFor,
  type NavigationStateLike,
  type ScrollMemory,
  type ScrollRoute,
} from "@/client/logic/navigation/scrollMemory";
import {
  INITIAL_TOP_BAR_STATE,
  nextTopBarState,
  revealTopBar,
} from "@/client/logic/navigation/topBarAutoHide";

/**
 * Web document scrolling, the parts that need the browser (WebNavShell mounts
 * it; see docs/server-guide.md, "Web Document Scrolling").
 *
 * - **Per-route offsets.** Every screen shares the document's one scroll
 *   position, so a pushed screen starts at the top and going back puts the
 *   page where that screen was left. Offsets are recorded from the scroll
 *   listener as the page moves, never read when leaving: by then the outgoing
 *   screen is `display: none` and the browser has already clamped the offset
 *   to the shorter page. The restore runs in a layout effect, before the new
 *   screen paints. A screen whose content arrives late (a lazy chunk) is
 *   followed with a ResizeObserver for up to a second, until the page is tall
 *   enough or the visitor scrolls. The browser's own restoration is off
 *   (`history.scrollRestoration = "manual"`): it would fight this one.
 * - **The top bar.** In phone-width overlay mode the shell's top bar slides
 *   away while the page scrolls down and returns on any scroll up. The state
 *   lives in an attribute on <html> (`data-web-top-bar="hidden"`), toggled from
 *   a passive scroll listener, never React state, so there is no render per
 *   scroll frame and the server markup never disagrees with the client. CSS
 *   in WebNavShell does the sliding.
 */

/** On <html> while the top bar is slid away. */
export const WEB_TOP_BAR_HIDDEN_ATTRIBUTE = "data-web-top-bar";

/** How long a restore keeps waiting for a late screen to grow tall enough. */
const RESTORE_WAIT_MS = 1000;

export interface WebPageScrollOptions {
  /** Slide the top bar away on scroll down (overlay mode only). */
  autoHideTopBar: boolean;
  /** Keep the top bar shown: the drawer is open. */
  pinned: boolean;
  /** Within this distance of the top the bar always shows: its own height. */
  revealZone: number;
}

/** Only a browser has a document to scroll (not native, not the server render). */
function inBrowser(): boolean {
  return Platform.OS === "web" && typeof window !== "undefined" && typeof document !== "undefined";
}

function maxScrollY(): number {
  return document.documentElement.scrollHeight - window.innerHeight;
}

function setTopBarHidden(hidden: boolean) {
  const root = document.documentElement;
  if (hidden) root.setAttribute(WEB_TOP_BAR_HIDDEN_ATTRIBUTE, "hidden");
  else root.removeAttribute(WEB_TOP_BAR_HIDDEN_ATTRIBUTE);
}

/**
 * Scrolls to `target`, then keeps re-applying it while the page grows (late
 * content) until it lands, the wait runs out, or the visitor takes over.
 * Returns a cancel.
 */
function scrollToWhenTallEnough(target: number): () => void {
  window.scrollTo(0, target);
  if (target <= 0 || maxScrollY() >= target || typeof ResizeObserver === "undefined") {
    return () => {};
  }
  const userInput = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
  let observer: ResizeObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = () => {
    observer?.disconnect();
    observer = null;
    if (timer) clearTimeout(timer);
    timer = null;
    for (const type of userInput) window.removeEventListener(type, stop);
  };
  observer = new ResizeObserver(() => {
    window.scrollTo(0, target);
    if (maxScrollY() >= target) stop();
  });
  observer.observe(document.body);
  timer = setTimeout(stop, RESTORE_WAIT_MS);
  for (const type of userInput) window.addEventListener(type, stop, { passive: true });
  return stop;
}

export function useWebPageScroll({ autoHideTopBar, pinned, revealZone }: WebPageScrollOptions): void {
  const state = useRootNavigationState() as NavigationStateLike | undefined;
  const pathname = usePathname();
  const key = focusedRouteKey(state);

  const memoryRef = useRef<ScrollMemory | null>(null);
  const routeRef = useRef<ScrollRoute | null>(null);
  const traversalRef = useRef(false);
  const cancelRestoreRef = useRef<() => void>(() => {});
  const topBarRef = useRef(INITIAL_TOP_BAR_STATE);
  const optionsRef = useRef({ autoHideTopBar, pinned, revealZone });

  const memory = () => {
    if (!memoryRef.current) memoryRef.current = createScrollMemory();
    return memoryRef.current;
  };

  // Listeners, once: offsets are recorded on every scroll event, the top bar
  // is decided at most once per frame.
  useEffect(() => {
    if (!inBrowser()) return;
    const { history } = window;
    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";

    const onPopState = () => {
      traversalRef.current = true;
    };

    let frame = 0;
    const decideTopBar = () => {
      frame = 0;
      const options = optionsRef.current;
      if (!options.autoHideTopBar) return;
      const next = nextTopBarState(topBarRef.current, {
        scrollY: window.scrollY,
        maxScrollY: maxScrollY(),
        revealZone: options.revealZone,
        pinned: options.pinned,
      });
      if (next.hidden !== topBarRef.current.hidden) setTopBarHidden(next.hidden);
      topBarRef.current = next;
    };
    const onScroll = () => {
      if (routeRef.current) rememberScroll(memory(), routeRef.current, window.scrollY);
      if (!frame) frame = window.requestAnimationFrame(decideTopBar);
    };

    window.addEventListener("popstate", onPopState);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      cancelRestoreRef.current();
      history.scrollRestoration = previousRestoration;
      setTopBarHidden(false);
    };
  }, []);

  // The bar is always shown outside overlay mode and while the drawer is open.
  useEffect(() => {
    optionsRef.current = { autoHideTopBar, pinned, revealZone };
    if (!inBrowser()) return;
    if (!autoHideTopBar || pinned) {
      topBarRef.current = revealTopBar(window.scrollY, maxScrollY());
      setTopBarHidden(false);
    }
  }, [autoHideTopBar, pinned, revealZone]);

  // A new focused screen: put the page where that screen was left, or at the
  // top, before it paints.
  useLayoutEffect(() => {
    if (!inBrowser() || !key) return;
    const route: ScrollRoute = { key, path: pathname };
    const previous = routeRef.current;
    routeRef.current = route;
    // The first screen keeps whatever offset the browser gave the page.
    if (!previous || previous.key === key) {
      traversalRef.current = false;
      return;
    }

    const remembered = memory();
    forgetRemovedRoutes(remembered, collectRouteKeys(state));
    const target = scrollTargetFor(remembered, route, { traversal: traversalRef.current });
    traversalRef.current = false;
    cancelRestoreRef.current();
    cancelRestoreRef.current = scrollToWhenTallEnough(target);
    topBarRef.current = revealTopBar(window.scrollY, maxScrollY());
    setTopBarHidden(false);
    // `state` and `pathname` change with `key`; the guard above ignores the
    // renders where only they change.
  }, [key, pathname, state]);
}
