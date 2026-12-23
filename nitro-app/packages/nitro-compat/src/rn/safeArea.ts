/**
 * Safe-area insets and a frame set for part of the tree.
 *
 * These are `react-native-safe-area-context`'s two contexts (its shim exports them under the
 * library's names). They live here so `WindowPortal` can clear them without importing the shim,
 * which imports it. `null`, the default, means nothing is set and a reader answers for the window.
 */
import { createContext } from 'react'
import type { EdgeInsets } from 'nitro-ui-renderer'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export const SafeAreaInsetsContext = createContext<EdgeInsets | null>(null)
export const SafeAreaFrameContext = createContext<Rect | null>(null)
