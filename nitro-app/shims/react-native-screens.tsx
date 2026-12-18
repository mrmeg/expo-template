/** `react-native-screens`: the one piece the kit uses, drawn through the window portal. */
import type { ReactNode } from 'react'
import { WindowPortal } from '~/rn/portal'

export function FullWindowOverlay({ children }: { children?: ReactNode }) {
  return <WindowPortal>{children}</WindowPortal>
}

export function enableScreens(): void {}
export function enableFreeze(): void {}
