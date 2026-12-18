/** What a React Native `ref` gives: the measuring methods, on top of the NitroUI view. */
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'

type MeasureCallback = (x: number, y: number, width: number, height: number, pageX: number, pageY: number) => void
type WindowCallback = (x: number, y: number, width: number, height: number) => void

export interface NativeHandle {
  /** The NitroUI view, or null before mount and after unmount. */
  readonly native: NativeView | null
  measure(callback: MeasureCallback): void
  measureInWindow(callback: WindowCallback): void
  measureLayout(relativeTo: NativeHandle | null, onSuccess: WindowCallback, onFail?: () => void): void
  getBoundingClientRect(): { x: number; y: number; left: number; top: number; width: number; height: number }
  setNativeProps(props: Record<string, unknown>): void
  focus(): void
  blur(): void
}

export function makeHandle(get: () => NativeView | null): NativeHandle {
  return {
    get native() {
      return get()
    },
    measure(callback) {
      const view = get()
      if (view === null) return
      const frame = view.getFrame()
      const inWindow = view.getFrameInWindow()
      callback(frame.x, frame.y, frame.width, frame.height, inWindow.x, inWindow.y)
    },
    measureInWindow(callback) {
      const view = get()
      if (view === null) return
      const frame = view.getFrameInWindow()
      callback(frame.x, frame.y, frame.width, frame.height)
    },
    measureLayout(relativeTo, onSuccess, onFail) {
      const view = get()
      const other = relativeTo?.native ?? null
      if (view === null || other === null) {
        onFail?.()
        return
      }
      const frame = view.getFrameInWindow()
      const origin = other.getFrameInWindow()
      onSuccess(frame.x - origin.x, frame.y - origin.y, frame.width, frame.height)
    },
    getBoundingClientRect() {
      const view = get()
      if (view === null) return { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 }
      const frame = view.getFrameInWindow()
      return { x: frame.x, y: frame.y, left: frame.x, top: frame.y, width: frame.width, height: frame.height }
    },
    setNativeProps() {},
    focus() {},
    blur() {},
  }
}
