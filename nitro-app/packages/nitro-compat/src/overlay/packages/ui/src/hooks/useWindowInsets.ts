import { useSafeAreaInsets, type EdgeInsets } from 'nitro-ui-renderer'

/**
 * The safe-area insets of the closest view controller.
 *
 * The kit reads `react-native-safe-area-context`'s provider and falls back to
 * the launch window. NitroUI knows the insets per view controller: a stack
 * screen's include its navigation bar, a tab's include the tab bar, and an
 * overlay drawn through `WindowPortal` reads the window's.
 */
export function useWindowInsets(): EdgeInsets {
  return useSafeAreaInsets()
}
