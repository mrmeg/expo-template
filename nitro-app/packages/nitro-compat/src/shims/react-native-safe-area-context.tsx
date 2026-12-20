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
 */
import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { useSafeAreaInsets as useHostInsets, type EdgeInsets } from 'nitro-ui-renderer'
import { OverlayControllerContext } from '~/rn/portal'
import { View } from '~/rn/View'
import { getWindowController, getWindowMetrics } from '~/rn/window'

export type { EdgeInsets }

const NONE: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 }

/** The insets of what overlays cover: the window, or the native modal a screen is presented in. */
export function useSafeAreaInsets(): EdgeInsets {
  const scoped = useContext(OverlayControllerContext)
  const controller = scoped ?? getWindowController()
  const store = useMemo(() => {
    let snapshot = NONE
    return {
      read: () => {
        if (controller === undefined) return snapshot
        const now = controller.view.safeAreaInsets
        if (now.top !== snapshot.top || now.right !== snapshot.right || now.bottom !== snapshot.bottom || now.left !== snapshot.left) {
          snapshot = { top: now.top, right: now.right, bottom: now.bottom, left: now.left }
        }
        return snapshot
      },
      subscribe: (changed: () => void) => {
        if (controller === undefined) return () => {}
        const subscription = controller.addOnSafeAreaInsetsChangedListener(changed)
        return () => subscription.remove()
      },
    }
  }, [controller])
  return useSyncExternalStore(store.subscribe, store.read)
}

export function useSafeAreaFrame() {
  const metrics = getWindowMetrics()
  return { x: 0, y: 0, width: metrics.width, height: metrics.height }
}

export const SafeAreaInsetsContext = createContext<EdgeInsets | null>(null)
export const SafeAreaFrameContext = createContext<{ x: number; y: number; width: number; height: number } | null>(null)

export function SafeAreaProvider({ children }: { children?: ReactNode; [prop: string]: unknown }) {
  return children
}

type Edge = 'top' | 'right' | 'bottom' | 'left'

export function SafeAreaView({ style, edges, children }: { style?: unknown; edges?: readonly Edge[]; children?: ReactNode; [prop: string]: unknown }) {
  const insets = useHostInsets()
  const applied = edges ?? (['top', 'right', 'bottom', 'left'] as const)
  const padding = {
    paddingTop: applied.includes('top') ? insets.top : 0,
    paddingRight: applied.includes('right') ? insets.right : 0,
    paddingBottom: applied.includes('bottom') ? insets.bottom : 0,
    paddingLeft: applied.includes('left') ? insets.left : 0,
  }
  return <View style={[padding, style]}>{children}</View>
}

export const initialWindowMetrics = null

export function withSafeAreaInsets<Props>(Component: Props): Props {
  return Component
}
