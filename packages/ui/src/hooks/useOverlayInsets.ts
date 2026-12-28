import { useMemo } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { spacing } from "../constants/spacing";

/**
 * How far a floating surface (menu, select list, popover, tooltip) stays from
 * each edge of the window: the safe area, and never less than `spacing.sm`. The
 * safe area is 0 at the sides of a phone, so a menu moved inward to fit ended up
 * touching the edge.
 */
export function useOverlayInsets() {
  const { top, right, bottom, left } = useSafeAreaInsets();
  return useMemo(
    () => ({
      top: Math.max(top, spacing.sm),
      right: Math.max(right, spacing.sm),
      bottom: Math.max(bottom, spacing.sm),
      left: Math.max(left, spacing.sm),
    }),
    [top, right, bottom, left],
  );
}
