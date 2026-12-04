import { useEffect } from "react";
import type { ViewStyle } from "react-native";

/**
 * Web document scrolling — the browser's own page scroll instead of a
 * `ScrollView` per screen, so mobile browsers collapse their toolbars as the
 * page scrolls. Opt in with `<UIProvider webDocumentScroll>`; see the
 * package README ("Web document scrolling").
 */

/**
 * The attribute `Screen scroll` puts on its root when document scrolling is
 * on (`dataSet={{ documentScrollPage: "true" }}`). The stylesheet below keys
 * every rule off it, never off react-native-web's generated class names.
 */
export const WEB_DOCUMENT_SCROLL_PAGE_ATTRIBUTE = "data-document-scroll-page";

/** `dataSet` for a View that should scroll with the document (react-native-web turns it into the attribute above). */
export const webDocumentScrollPageDataSet = { documentScrollPage: "true" } as const;

/**
 * The stylesheet `UIProvider webDocumentScroll` adds to the page head.
 *
 * - The page grows past the window: `html`, `body` and `#root` lose the fixed
 *   `height: 100%` and `body { overflow: hidden }` that Expo's
 *   `ScrollViewStyleReset` sets, and `#root` keeps at least the dynamic
 *   viewport height so a short page still fills the screen.
 * - Navigators put every screen in `position: absolute` (an absolute box adds
 *   nothing to the page's height). Each element that contains a document
 *   page is put back in normal flow. Inactive screens keep their inline
 *   `display: none`, so they take no height.
 * - A screen without a document page keeps its absolute screen box: it fills
 *   the viewport-height box, and whatever scrolls inside it (a virtualized
 *   list) scrolls on its own, exactly as before.
 * - `:root` raises the specificity over the reset, which is plain `html`,
 *   `body` and `#root`, so the order of the two stylesheets does not matter.
 */
export function getWebDocumentScrollCss(): string {
  const page = `[${WEB_DOCUMENT_SCROLL_PAGE_ATTRIBUTE}]`;
  return [
    ":root{height:auto}",
    ":root body{height:auto;overflow:visible}",
    ":root #root{height:auto;min-height:100vh;min-height:100dvh}",
    `#root div:has(${page}){position:relative}`,
    // A ScrollView clipped sideways content; `clip` does the same without
    // turning the page into a scroll container of its own.
    `#root ${page}{overflow-x:clip}`,
  ].join("\n");
}

/**
 * Fills the viewport whatever the page's scroll offset (`position: fixed`).
 * Overlays use it in place of `StyleSheet.absoluteFill` while document
 * scrolling is on; react-native-web passes `fixed` through.
 */
export const webFixedFill = {
  position: "fixed",
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
} as unknown as ViewStyle;

let lockCount = 0;
let savedBodyStyle: { overflow: string; marginRight: string } | null = null;

/**
 * Stops the page scrolling while a modal overlay is open; returns the release.
 * Counted, so nested overlays release in any order. Sets `overflow: hidden` on
 * `body` (which carries over to the page's scroller) and widens `body`'s right
 * margin by the scrollbar it removes, so nothing shifts sideways on desktop.
 * This is the same thing Radix's `react-remove-scroll` does for the dialogs,
 * so the two can stack. A no-op outside the browser.
 */
export function lockWebDocumentScroll(): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") return () => {};
  const { body, documentElement } = document;
  if (lockCount === 0) {
    const gap = Math.max(0, window.innerWidth - documentElement.clientWidth);
    savedBodyStyle = { overflow: body.style.overflow, marginRight: body.style.marginRight };
    if (gap > 0) {
      const margin = parseFloat(window.getComputedStyle(body).marginRight) || 0;
      body.style.marginRight = `${margin + gap}px`;
    }
    body.style.overflow = "hidden";
  }
  lockCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount -= 1;
    if (lockCount === 0 && savedBodyStyle) {
      body.style.overflow = savedBodyStyle.overflow;
      body.style.marginRight = savedBodyStyle.marginRight;
      savedBodyStyle = null;
    }
  };
}

/** Holds {@link lockWebDocumentScroll} while `active` is true. */
export function useWebDocumentScrollLock(active: boolean): void {
  useEffect(() => (active ? lockWebDocumentScroll() : undefined), [active]);
}
