import { createContext, use } from "react";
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
 * True on web when the app opted into document scrolling: `Screen scroll`
 * renders a page the document scrolls instead of a `ScrollView`, and overlays
 * position against the viewport and lock the page while they are open.
 * Always `false` on native.
 */
export function useWebDocumentScroll(): boolean {
  const enabled = use(WebDocumentScrollContext);
  return Platform.OS === "web" && enabled;
}
