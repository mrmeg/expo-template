import { createContext, createElement, use, type ReactNode } from "react";
import { Platform } from "react-native";

/**
 * Whether the app opted into web document scrolling (`<UIProvider
 * webDocumentScroll>`). `UIProvider` provides it; nothing else should.
 *
 * Off by default: an app that never opts in renders exactly what it did
 * before, on every platform.
 */
export const WebDocumentScrollContext = createContext(false);

/**
 * Whether a `Screen scroll` rendered here becomes the document's page. True
 * except inside {@link WebDocumentScrollOff}.
 */
const WebDocumentScrollPageContext = createContext(true);

/**
 * True on web when the app opted into document scrolling: `Screen scroll`
 * renders a page the document scrolls instead of a `ScrollView`, and overlays
 * position against the viewport and lock the page while they are open.
 * Always `false` on native.
 */
export function useWebDocumentScroll(): boolean {
  const enabled = use(WebDocumentScrollContext);
  return Platform.OS === "web" && enabled;
}

/**
 * True where a `Screen scroll` should render the document's page: document
 * scrolling is on ({@link useWebDocumentScroll}) and no
 * {@link WebDocumentScrollOff} is above.
 */
export function useWebDocumentScrollPage(): boolean {
  const page = use(WebDocumentScrollPageContext);
  return useWebDocumentScroll() && page;
}

/**
 * Content that is not the page: a `Screen scroll` inside keeps its own
 * `ScrollView` instead of becoming the document's page. The kit's overlays
 * (Dialog, AlertDialog, Drawer, BottomSheet, Popover) wrap their
 * content in it; wrap any other overlay, panel or fixed layer of your own
 * that hosts a `Screen scroll`. Everything else stays as it was: overlays
 * opened from inside still cover the window and hold the page.
 */
export function WebDocumentScrollOff({ children }: { children?: ReactNode }) {
  return createElement(WebDocumentScrollPageContext.Provider, { value: false }, children);
}
