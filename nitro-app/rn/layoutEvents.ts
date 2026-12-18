/**
 * `onLayout` for NitroUI views, which report no layout events.
 *
 * NitroUI lays the tree out synchronously as React commits, so a view's frame
 * is current in a layout effect. Frames also change without a commit of the
 * view that listens (a sibling grows, the window rotates), so while any view
 * listens its frame is read once per display frame.
 */
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'

export interface LayoutRectangle {
  x: number
  y: number
  width: number
  height: number
}

export interface LayoutChangeEvent {
  nativeEvent: { layout: LayoutRectangle }
}

interface Tracked {
  callback: (event: LayoutChangeEvent) => void
  x: number
  y: number
  width: number
  height: number
}

const tracked = new Map<NativeView, Tracked[]>()
let frameRequest: number | undefined

function report(view: NativeView, entry: Tracked): void {
  let frame: LayoutRectangle
  try {
    frame = view.getFrame()
  } catch {
    return
  }
  if (frame.x === entry.x && frame.y === entry.y && frame.width === entry.width && frame.height === entry.height) return
  entry.x = frame.x
  entry.y = frame.y
  entry.width = frame.width
  entry.height = frame.height
  entry.callback({ nativeEvent: { layout: { x: frame.x, y: frame.y, width: frame.width, height: frame.height } } })
}

function tick(): void {
  frameRequest = undefined
  for (const [view, entries] of [...tracked]) {
    for (const entry of [...entries]) {
      if (tracked.get(view)?.includes(entry) === true) report(view, entry)
    }
  }
  if (tracked.size > 0) frameRequest = requestAnimationFrame(tick)
}

/** Starts reporting a view's frame. Call from a layout effect; the first report is immediate. */
export function trackLayout(view: NativeView, callback: (event: LayoutChangeEvent) => void): () => void {
  const entry: Tracked = { callback: callback, x: Number.NaN, y: Number.NaN, width: Number.NaN, height: Number.NaN }
  const entries = tracked.get(view)
  if (entries === undefined) tracked.set(view, [entry])
  else entries.push(entry)
  report(view, entry)
  frameRequest ??= requestAnimationFrame(tick)
  return () => {
    const current = tracked.get(view)
    if (current === undefined) return
    const index = current.indexOf(entry)
    if (index !== -1) current.splice(index, 1)
    if (current.length === 0) tracked.delete(view)
  }
}

/** Reports a tracked view's frame now, if it changed. Call after a commit of that view. */
export function checkLayout(view: NativeView): void {
  const entries = tracked.get(view)
  if (entries === undefined) return
  for (const entry of [...entries]) report(view, entry)
}
