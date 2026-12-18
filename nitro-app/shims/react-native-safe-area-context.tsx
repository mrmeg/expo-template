/** `react-native-safe-area-context` on NitroUI's safe-area hook. */
import { createContext, type ReactNode } from 'react'
import { useSafeAreaInsets as useHostInsets, type EdgeInsets } from 'nitro-ui-renderer'
import { View } from '~/rn/View'
import { getWindowMetrics } from '~/rn/window'

export type { EdgeInsets }

/** The insets of the closest view controller: inside a stack screen, below its header. */
export function useSafeAreaInsets(): EdgeInsets {
  return useHostInsets()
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
