import type { Theme } from "../constants/colors";

/**
 * Fill for a selected segment raised out of a `muted` track: ThemeSelector,
 * SegmentedControl's "surface" pill and the `pill` Tabs trigger.
 *
 * Light: `background`, a white pill lifted off the grey track by its shadow.
 * Dark: `borderStrong`, one visible step lighter than `muted`. `background`
 * is darker than the track there, so the selection read as a hole rather
 * than a raised pill.
 */
export function raisedSelectionFill(theme: Theme): string {
  return theme.dark ? theme.colors.borderStrong : theme.colors.background;
}
