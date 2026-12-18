/**
 * Keyboard pieces for NitroUI. The native file re-exports
 * `react-native-keyboard-controller`; here the scroll view pads its content by
 * the keyboard's height, which NitroUI reports per view controller.
 */
import { useEffect, useState, type ReactElement, type ReactNode, type Ref } from 'react'
import { Keyboard, ScrollView, View, type ScrollViewProps, type ViewStyle } from 'react-native'
import { getKeyboardInset, subscribeKeyboard } from '~/rn/window'

export function KeyboardProvider({ children }: { children: ReactNode }): ReactElement {
  return children as ReactElement
}

function useKeyboardInset(): number {
  const [inset, setInset] = useState(getKeyboardInset)
  useEffect(() => subscribeKeyboard(setInset), [])
  return inset
}

export function useKeyboardVisible(): boolean {
  return useKeyboardInset() > 0
}

type AwareProps = ScrollViewProps & { bottomOffset?: number; ref?: Ref<unknown>; [key: string]: unknown }

/** A scroll view that keeps its content reachable above the keyboard. */
export function KeyboardAwareScrollView({ contentContainerStyle, bottomOffset = 0, children, ...rest }: AwareProps): ReactElement {
  const inset = useKeyboardInset()
  return (
    <ScrollView {...rest} contentContainerStyle={[contentContainerStyle, inset > 0 ? { paddingBottom: inset + bottomOffset } : null]}>
      {children}
    </ScrollView>
  )
}

export function KeyboardDismissBoundary({ children, style }: { children: ReactNode; style?: ViewStyle }): ReactElement {
  return <View style={style}>{children}</View>
}

export { Keyboard }
