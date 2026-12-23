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
import { useContext, useMemo, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import { useSafeAreaInsets as useHostInsets, type EdgeInsets } from 'nitro-ui-renderer'
import { useOverlayInsets } from '~/rn/portal'
import { SafeAreaFrameContext, SafeAreaInsetsContext, type Rect } from '~/rn/safeArea'
import { flattenStyle } from '~/rn/style'
import { View, type ViewProps } from '~/rn/View'
import { getWindowMetrics, subscribeWindow } from '~/rn/window'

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

/** The frame set above with `SafeAreaFrameContext.Provider`, or else the window's, one object per size. */
export function useSafeAreaFrame(): Rect {
  const set = useContext(SafeAreaFrameContext)
  const { width, height } = useSyncExternalStore(subscribeWindow, getWindowMetrics)
  const windowFrame = useMemo(() => ({ x: 0, y: 0, width: width, height: height }), [width, height])
  return set ?? windowFrame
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

export type Edge = 'top' | 'right' | 'bottom' | 'left'
export type EdgeMode = 'off' | 'additive' | 'maximum'
export type EdgeRecord = Partial<Record<Edge, EdgeMode>>
export type Edges = readonly Edge[] | Readonly<EdgeRecord>

export interface SafeAreaViewProps extends ViewProps {
  /** Whether the insets go into the view's padding (the default) or its margin. */
  mode?: 'padding' | 'margin'
  /** The edges that get their inset added, or a mode for each edge. An edge left out is `off`. */
  edges?: Edges
}

const EDGES = [
  { edge: 'top', side: 'Top', axis: 'Vertical' },
  { edge: 'right', side: 'Right', axis: 'Horizontal' },
  { edge: 'bottom', side: 'Bottom', axis: 'Vertical' },
  { edge: 'left', side: 'Left', axis: 'Horizontal' },
] as const

function edgeMode(edges: Edges | null | undefined, edge: Edge): EdgeMode {
  if (edges == null) return 'additive'
  if (Array.isArray(edges)) return edges.includes(edge) ? 'additive' : 'off'
  return (edges as EdgeRecord)[edge] ?? 'off'
}

/**
 * Pads by the insets of the closest view controller, less what the insets set above take away from
 * the window's. A screen's own insets can hold more than the window's (a translucent navigation
 * bar, a tab bar) or less (nothing at the top under an opaque bar), so the set ones are not a
 * limit to compare with: the difference they make to the window's is what the app covers itself.
 * Set insets never add to an edge.
 *
 * An inset is added to the caller's own padding for that edge, or with `maximum` the larger of
 * the two is used. An edge that is `off` or has no inset is not written, so the caller's style
 * stands there as it is.
 */
export function SafeAreaView({ style, edges, mode, ...rest }: SafeAreaViewProps) {
  const insets = useHostInsets()
  const covered = useOverlayInsets()
  const set = useContext(SafeAreaInsetsContext)
  const own = flattenStyle(style)
  const kind = mode === 'margin' ? 'margin' : 'padding'
  const applied: Record<string, number> = {}
  for (const { edge, side, axis } of EDGES) {
    const edgeIs = edgeMode(edges, edge)
    if (edgeIs === 'off') continue
    const reduction = set === null ? 0 : Math.max(0, covered[edge] - set[edge])
    const inset = Math.max(0, insets[edge] - reduction)
    if (inset === 0) continue
    const given = own?.[kind + side] ?? own?.[kind + axis] ?? own?.[kind]
    const current = typeof given === 'number' ? given : 0
    applied[kind + side] = edgeIs === 'maximum' ? Math.max(current, inset) : current + inset
  }
  return <View {...rest} style={[style, applied]} />
}

export const initialWindowMetrics = null

export interface WithSafeAreaInsetsProps {
  insets: EdgeInsets
}

/** Gives `Component` the insets `useSafeAreaInsets` answers with, as its `insets` prop. A `ref` goes through to it. */
export function withSafeAreaInsets<Props>(Component: ComponentType<Props & WithSafeAreaInsetsProps>): ComponentType<Props> {
  return function WithSafeAreaInsets(props: Props) {
    const insets = useSafeAreaInsets()
    return <Component {...props} insets={insets} />
  }
}
