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

const PILL_SHADOW = {
  light: "0 1px 3px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.06)",
  dark: "0 1px 2px rgba(0, 0, 0, 0.4)",
};

/** The raised pill's shadow: what lifts a selected segment off its track. */
export function raisedSelectionShadow(theme: Theme): string {
  return theme.dark ? PILL_SHADOW.dark : PILL_SHADOW.light;
}
