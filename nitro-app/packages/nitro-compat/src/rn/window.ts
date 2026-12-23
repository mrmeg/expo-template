/**
 * The window the app draws in: its size, scale and top view controller.
 *
 * `src/index.tsx` calls `attachWindow` before the first render, so the first
 * frame already lays out at the real width instead of a guess.
 */
import type { ViewController } from 'nitro-ui-renderer/hybrids'

export interface WindowMetrics {
  width: number
  height: number
  scale: number
  fontScale: number
}

let metrics: WindowMetrics = { width: 390, height: 844, scale: 3, fontScale: 1 }
let controller: ViewController | undefined
let keyboardInset = 0
const sizeListeners = new Set<() => void>()
const keyboardListeners = new Set<(inset: number) => void>()
const attachListeners = new Set<() => void>()

export function getWindowMetrics(): WindowMetrics {
  return metrics
}

export function subscribeWindow(listener: () => void): () => void {
  sizeListeners.add(listener)
  return () => {
    sizeListeners.delete(listener)
  }
}

/**
 * Runs `listener` each time a window is attached, once its controller and size are in place.
 * `rn/apis` reads the colour scheme again then, which NitroUI cannot give on iOS before a window exists.
 */
export function subscribeWindowAttached(listener: () => void): () => void {
  attachListeners.add(listener)
  return () => {
    attachListeners.delete(listener)
  }
}

/** The view controller of the window, which overlays draw over. Undefined before the app starts. */
export function getWindowController(): ViewController | undefined {
  return controller
}

export function getKeyboardInset(): number {
  return keyboardInset
}

/**
 * Where the keyboard's top edge is in the window, or the window's bottom edge when it is down.
 * NitroUI's inset is how far the keyboard reaches above the bottom safe area, on both platforms,
 * so the safe area is taken off as well.
 */
export function getKeyboardTop(): number {
  if (keyboardInset <= 0) return metrics.height
  const safeBottom = controller?.view.safeAreaInsets.bottom ?? 0
  return metrics.height - safeBottom - keyboardInset
}

export function subscribeKeyboard(listener: (inset: number) => void): () => void {
  keyboardListeners.add(listener)
  return () => {
    keyboardListeners.delete(listener)
  }
}

function setSize(width: number, height: number): void {
  if (width <= 0 || height <= 0) return
  if (width === metrics.width && height === metrics.height) return
  metrics = { ...metrics, width: width, height: height }
  for (const listener of [...sizeListeners]) listener()
}

export function attachWindow(root: ViewController, screen: { size: { width: number; height: number }; displayScale: number }): () => void {
  controller = root
  metrics = { ...metrics, scale: screen.displayScale > 0 ? screen.displayScale : metrics.scale }
  const frame = root.view.getFrame()
  if (frame.width > 0 && frame.height > 0) setSize(frame.width, frame.height)
  else setSize(screen.size.width, screen.size.height)
  const size = root.addOnSizeChangedListener(next => setSize(next.width, next.height))
  keyboardInset = root.keyboardInset
  const keyboard = root.addOnKeyboardInsetChangedListener(inset => {
    keyboardInset = inset
    for (const listener of [...keyboardListeners]) listener(inset)
  })
  for (const listener of [...attachListeners]) listener()
  return () => {
    size.remove()
    keyboard.remove()
    if (controller === root) controller = undefined
  }
}
