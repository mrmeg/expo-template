import type { KeyboardDismissMode } from './KeyboardDismissMode'

/** Native scroll view settings. Only the fields present change. */
export interface ScrollOptions {
  scrollEnabled?: boolean
  bounces?: boolean
  alwaysBounceVertical?: boolean
  alwaysBounceHorizontal?: boolean
  keyboardDismissMode?: KeyboardDismissMode
  pagingEnabled?: boolean
}
