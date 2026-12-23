/**
 * `react-native-safe-area-context` on NitroUI's safe-area insets.
 *
 * NitroUI knows insets per view controller: a stack screen's include its
 * navigation bar and a tab's include the tab bar. The library's provider sits
 * at the root of an app, so its hook answers for the window, and that is what
 * this one does: status bar or island, home indicator, cutouts. Components
 * call it from the screen that opens a drawer, a menu or a sheet and pad
 * content that draws over the whole window with it; the opening screen's own
 * insets would be the wrong numbers there (none at all under an Android app bar).
 * The insets of the closest view controller are NitroUI's own `useSafeAreaInsets`,
 * which the screen frame in `src/App.tsx` and the kit's `useWindowInsets` use.
 *
 * An app that draws over part of the window itself (its own bar under the
 * stack, standing on the home indicator) sets the insets its screens have
 * with the library's own context, and every hook under it answers with them:
 *
 *   const insets = useSafeAreaInsets()
 *   <SafeAreaInsetsContext.Provider value={{ ...insets, bottom: 0 }}>…</SafeAreaInsetsContext.Provider>
 *
 * Give the provider the same object until a number changes: a new one renders
 * every reader again. Inside `WindowPortal` nothing is set, so an overlay opened
 * from such a screen still clears the home indicator.
 */
import { useContext, type ReactNode } from 'react'
import { useSafeAreaInsets as useHostInsets, type EdgeInsets } from 'nitro-ui-renderer'
import { useOverlayInsets } from '~/rn/portal'
import { SafeAreaFrameContext, SafeAreaInsetsContext, type Rect } from '~/rn/safeArea'
import { View } from '~/rn/View'
import { getWindowMetrics } from '~/rn/window'

export type { EdgeInsets, Rect }
export { SafeAreaFrameContext, SafeAreaInsetsContext }

/**
 * The insets set above with `SafeAreaInsetsContext.Provider`, or else those of what overlays
 * cover: the window, or the native modal a screen is presented in.
 */
export function useSafeAreaInsets(): EdgeInsets {
  const set = useContext(SafeAreaInsetsContext)
  const covered = useOverlayInsets()
  return set ?? covered
}

/** The frame set above with `SafeAreaFrameContext.Provider`, or else the window's. */
export function useSafeAreaFrame(): Rect {
  const set = useContext(SafeAreaFrameContext)
  const metrics = getWindowMetrics()
  return set ?? { x: 0, y: 0, width: metrics.width, height: metrics.height }
}

/**
 * Passes its children through. The hooks answer for the window without a provider, and at once,
 * so `initialMetrics` (the library's stand-in until its first measure) has nothing to stand in
 * for and is not read: callers pass it zeros, or another provider's numbers. This provider does
 * not measure from its own edge as the library's does. Where the insets differ for part of the
 * tree, set them with `SafeAreaInsetsContext.Provider`.
 */
export function SafeAreaProvider({ children }: { children?: ReactNode; [prop: string]: unknown }) {
  return children
}

type Edge = 'top' | 'right' | 'bottom' | 'left'

const ALL_EDGES: readonly Edge[] = ['top', 'right', 'bottom', 'left']

/**
 * Pads by the insets of the closest view controller (a stack screen's leave out what its
 * navigation bar covers), and by no more than the insets set above, so an edge the app covers
 * itself is not padded again.
 */
export function SafeAreaView({ style, edges, children }: { style?: unknown; edges?: readonly Edge[]; children?: ReactNode; [prop: string]: unknown }) {
  const insets = useHostInsets()
  const set = useContext(SafeAreaInsetsContext)
  const applied = edges ?? ALL_EDGES
  const inset = (edge: Edge) => {
    if (!applied.includes(edge)) return 0
    return set === null ? insets[edge] : Math.min(insets[edge], set[edge])
  }
  const padding = { paddingTop: inset('top'), paddingRight: inset('right'), paddingBottom: inset('bottom'), paddingLeft: inset('left') }
  return <View style={[padding, style]}>{children}</View>
}

export const initialWindowMetrics = null

export function withSafeAreaInsets<Props>(Component: Props): Props {
  return Component
}
