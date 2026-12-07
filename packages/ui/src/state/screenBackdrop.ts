import { createContext, use, type ReactNode } from "react";

/**
 * Optional ambient backdrop rendered behind every `Screen` in the subtree
 * (`<UIProvider screenBackdrop={<ScreenGlow />}>`). Off by default (`null`),
 * so apps that do not opt in render identically to before. Individual screens
 * can override or opt out with `<Screen backdrop={null}>`.
 */
export const ScreenBackdropContext = createContext<ReactNode>(null);

export function useScreenBackdrop(): ReactNode {
  return use(ScreenBackdropContext);
}
