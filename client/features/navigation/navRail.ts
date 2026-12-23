import { useDimensions } from "@mrmeg/expo-ui/hooks";

/** Rail width per the mockups' 248px drawer column. */
export const WEB_NAV_RAIL_WIDTH = 248;

/**
 * Whether the window has room to dock the web sidebar beside the page: wider
 * than `SCREEN_SIZES.SMALL` (768). The one rule for everything that depends on
 * it: the shell that docks the rail, the pane width the stack headers measure
 * their titles against, and which screens go without a header. A visitor can
 * still collapse the rail; that swaps in the shell's top bar and changes none
 * of the header choices. SSR-aware through `useDimensions`.
 */
export function useNavRailDocks(): boolean {
  return !useDimensions().isSmallScreen;
}
