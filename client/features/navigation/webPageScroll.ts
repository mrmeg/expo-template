import { useEffect, useLayoutEffect, useState } from "react";
import { Platform } from "react-native";
import { usePathname, useRootNavigationState } from "expo-router";

import {
  createPageScrollController,
  isPageHeld,
  type PageScrollOptions,
} from "@/client/logic/navigation/pageScroll";
import {
  collectRouteKeys,
  focusedRouteKey,
  type NavigationStateLike,
} from "@/client/logic/navigation/scrollMemory";

/**
 * Web document scrolling, the parts that need the browser (WebNavShell mounts
 * it; see docs/server-guide.md, "Web Document Scrolling"). The decisions live
 * in `client/logic/navigation/pageScroll.ts`; this file feeds it events.
 *
 * - **Per-route offsets.** Every screen shares the document's one scroll
 *   position, so a pushed screen starts at the top and going back puts the
 *   page where that screen was left. Offsets are recorded from the scroll
 *   listener as the page moves, never read when leaving: by then the outgoing
 *   screen is `display: none` and the browser has already clamped the offset
 *   to the shorter page. The restore runs in a layout effect, before the new
 *   screen paints. A screen whose content arrives late (a lazy chunk) is
 *   followed with a ResizeObserver for up to a second, until the page is tall
 *   enough or the visitor scrolls; scroll events meanwhile are the restore's,
 *   not the visitor's, and are neither recorded nor allowed to move the top
 *   bar. The browser's own restoration is off (`history.scrollRestoration =
 *   "manual"`): it would fight this one, and it means a reload opens at the
 *   top.
 * - **The top bar.** In phone-width overlay mode the shell's top bar slides
 *   away while the page scrolls down and returns on any scroll up. The state
 *   lives in an attribute on <html> (`data-web-top-bar="hidden"`), toggled from
 *   a passive scroll listener, never React state, so there is no render per
 *   scroll frame and the server markup never disagrees with the client. CSS
 *   in WebNavShell does the sliding, and keeps the bar shown while keyboard
 *   focus is inside it.
 * - **Holds.** While an overlay locks or pins the page (the kit's lock on
 *   <html>, a pinned `position: fixed` body, Radix's `data-scroll-locked`),
 *   nothing is recorded or decided. A route change under a hold (an action
 *   that closes the overlay and navigates) puts the page at its target again
 *   once the hold lets go, seen by a MutationObserver on the styles and the
 *   attribute the hold check reads.
 */

/** On <html> while the top bar is slid away. */
export const WEB_TOP_BAR_HIDDEN_ATTRIBUTE = "data-web-top-bar";

/** How long a restore keeps waiting for a late screen to grow tall enough. */
const RESTORE_WAIT_MS = 1000;

export type WebPageScrollOptions = PageScrollOptions;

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

function pageHeld(): boolean {
  const { body, documentElement } = document;
  return isPageHeld({
    rootOverflow: documentElement.style.overflow,
    bodyOverflow: body.style.overflow,
    bodyPosition: body.style.position,
    bodyScrollLocked: body.hasAttribute("data-scroll-locked"),
  });
}

/**
 * Calls `released` once nothing holds the page. Every hold the check reads is
 * an inline style on <html> or <body>, or Radix's attribute on <body>, so a
 * MutationObserver on those sees each change; it reports after the change's
 * task, so after `@expo/ui`'s BottomSheet has unpinned body and scrolled back,
 * and before the next paint.
 */
function whenPageReleased(released: () => void): () => void {
  const observer = new MutationObserver(() => {
    if (pageHeld()) return;
    observer.disconnect();
    released();
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
  observer.observe(document.body, { attributes: true, attributeFilter: ["style", "data-scroll-locked"] });
  return () => observer.disconnect();
}

/**
 * Scrolls to `target`, then keeps re-applying it while the page grows (late
 * content) until it lands, the wait runs out, or the visitor takes over, and
 * calls `done` once when one of those happens. Returns a cancel that skips
 * `done`.
 */
function scrollToWhenTallEnough(target: number, done: () => void): () => void {
  window.scrollTo(0, target);
  if (target <= 0 || maxScrollY() >= target || typeof ResizeObserver === "undefined") {
    done();
    return () => {};
  }
  const userInput = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
  let observer: ResizeObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    observer?.disconnect();
    observer = null;
    if (timer) clearTimeout(timer);
    timer = null;
    for (const type of userInput) window.removeEventListener(type, finish);
  };
  function finish() {
    if (!observer) return;
    cancel();
    done();
  }
  observer = new ResizeObserver(() => {
    window.scrollTo(0, target);
    if (maxScrollY() >= target) finish();
  });
  observer.observe(document.body);
  timer = setTimeout(finish, RESTORE_WAIT_MS);
  for (const type of userInput) window.addEventListener(type, finish, { passive: true });
  return cancel;
}

export function useWebPageScroll({ autoHideTopBar, pinned, revealZone }: WebPageScrollOptions): void {
  const state = useRootNavigationState() as NavigationStateLike | undefined;
  const pathname = usePathname();
  const key = focusedRouteKey(state);

  // Created once; its environment reads the page only when called, so the
  // server render can create it too.
  const [controller] = useState(() =>
    createPageScrollController(
      {
        scrollY: () => window.scrollY,
        maxScrollY,
        setTopBarHidden,
        held: pageHeld,
        restore: scrollToWhenTallEnough,
        whenReleased: whenPageReleased,
      },
      { autoHideTopBar, pinned, revealZone },
    ),
  );

  // Listeners, once: offsets are recorded on every scroll event, the top bar
  // is decided at most once per frame.
  useEffect(() => {
    if (!inBrowser()) return;
    const { history } = window;
    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";

    const onPopState = () => controller.popState(window.location.pathname);
    let frame = 0;
    const decideTopBar = () => {
      frame = 0;
      controller.decideTopBar();
    };
    const onScroll = () => {
      controller.scrolled();
      if (!frame) frame = window.requestAnimationFrame(decideTopBar);
    };

    window.addEventListener("popstate", onPopState);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      controller.dispose();
      history.scrollRestoration = previousRestoration;
      setTopBarHidden(false);
    };
  }, [controller]);

  // Any change of mode, drawer or bar height re-anchors the top bar.
  useEffect(() => {
    if (!inBrowser()) return;
    controller.setOptions({ autoHideTopBar, pinned, revealZone });
  }, [controller, autoHideTopBar, pinned, revealZone]);

  // A new focused screen or path: put the page where it was left, or at the
  // top, before it paints. `state` changes with `key`; the controller ignores
  // changes that keep both the key and the path.
  useLayoutEffect(() => {
    if (!inBrowser() || !key) return;
    controller.routeChanged({ key, path: pathname }, collectRouteKeys(state));
  }, [controller, key, pathname, state]);
}
