import { createContext, useCallback, useContext } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

/** Vertical scroll metrics reported by a scrollable screen to its chrome (e.g. an auto-hiding header). */
export interface ScreenScrollMetrics {
  /** Current vertical scroll offset (`contentOffset.y`), unclamped. */
  y: number;
  /** Maximum scrollable vertical distance (`contentSize.height - layoutMeasurement.height`). */
  maxY: number;
}

/**
 * Per-screen chrome context provided by a navigator (such as a stack with a
 * transparent, auto-hiding header) so `<Screen>` and list-based screens can
 * clear the header at rest and report vertical scroll back to it.
 */
export interface ScreenChromeValue {
  /** Height of an overlaying transparent header above this screen, in points. */
  headerInset: number;
  /** Report vertical scroll metrics from the screen's primary scroll view or list. */
  onScroll?: (metrics: ScreenScrollMetrics) => void;
  /** Reveal the header (for example on focus or tab change). */
  revealHeader?: () => void;
}

export const DEFAULT_SCREEN_CHROME: ScreenChromeValue = { headerInset: 0 };

/**
 * Provided per stack screen by the app's navigator when it renders a
 * transparent overlaying header. Defaults to `{ headerInset: 0 }` so screens
 * outside such a navigator are unchanged.
 */
export const ScreenChromeContext = createContext<ScreenChromeValue>(DEFAULT_SCREEN_CHROME);

/** Read the current screen's chrome inset and scroll reporter. */
export function useScreenChrome(): ScreenChromeValue {
  return useContext(ScreenChromeContext);
}

/**
 * Build a React Native `onScroll` handler that forwards vertical scroll metrics
 * to the enclosing screen's chrome while preserving an optional caller handler.
 * Returns `callerOnScroll` directly when no chrome scroll listener is active.
 */
export function useScreenScrollHandler(
  callerOnScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void,
): ((event: NativeSyntheticEvent<NativeScrollEvent>) => void) | undefined {
  const { onScroll } = useScreenChrome();
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      callerOnScroll?.(event);
      if (!onScroll) return;
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const maxY = Math.max(0, contentSize.height - layoutMeasurement.height);
      onScroll({ y: contentOffset.y, maxY });
    },
    [callerOnScroll, onScroll],
  );
  return onScroll ? handleScroll : callerOnScroll;
}
