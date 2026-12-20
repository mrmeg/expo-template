/**
 * Draws a style on a view without a React render.
 *
 * An animation changes a style every display frame. Sending each frame through
 * React costs a render, and it does worse: a screen that is still loading
 * (`React.lazy` under `Suspense`) renders at a priority below ordinary updates
 * and one that never expires, so a spinner or a skeleton that updates state
 * every frame restarts that render every frame and the screen never appears.
 * React Native avoids this because its animations run outside React.
 *
 * So an animated view applies its style here, through the same setters React's
 * commit uses, and runs the layout pass itself when the style moved layout.
 * React still owns the view: its next commit compares against the props it
 * last committed and sets whatever differs from the value drawn now.
 */
import { useRef, type RefObject } from 'react'
import { getViewLayoutNode, viewPropsSetters } from 'nitro-ui-renderer'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import type { NativeHandle } from './handle'
import { applyExtras, applyOrigin, type HostExtras } from './host'
import { hostStyle, type HostStyle } from './style'
import { getWindowController } from './window'

type Setter = (view: NativeView, value: unknown, previous?: unknown) => void

/** Views that are the root of their own layout: the ones `WindowPortal` adds to the window. */
const overlayRoots = new Set<NativeView>()

export function addLayoutRoot(view: NativeView): () => void {
  overlayRoots.add(view)
  return () => {
    overlayRoots.delete(view)
  }
}

let layoutPending = false

/** Runs NitroUI's layout pass, as its renderer does after a commit. Calls in one tick share a pass. */
export function requestLayout(): void {
  if (layoutPending) return
  layoutPending = true
  queueMicrotask(() => {
    layoutPending = false
    const root = getWindowController()?.view
    if (root !== undefined) {
      const node = getViewLayoutNode(root)
      const frame = root.getFrame()
      nitroLayout.NLSolve(node, frame.width, frame.height)
      nitroLayout.NLApplyLayout(node)
    }
    for (const view of overlayRoots) {
      const node = getViewLayoutNode(view)
      nitroLayout.NLSolve(node, Number.NaN, Number.NaN)
      nitroLayout.NLApplyLayout(node)
    }
  })
}

function sameRecord(a: object | undefined, b: object | undefined): boolean {
  if (a === b) return true
  if (a === undefined || b === undefined) return false
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  let count = 0
  for (const key in left) {
    if (left[key] !== right[key]) return false
    count++
  }
  for (const _key in right) count--
  return count === 0
}

function sameExtras(a: HostExtras | undefined, b: HostExtras | undefined): boolean {
  if (a === b) return true
  if (a === undefined || b === undefined) return false
  return a.flexBasis === b.flexBasis && a.flex === b.flex && a.hidden === b.hidden
}

export interface DirectStyle {
  /** For the view that draws the style. Its handle exposes the NitroUI view. */
  ref: RefObject<NativeHandle | null>
  /** The style React committed. Call from a layout effect, so a render React drops is not counted. */
  rendered(style: unknown): void
  /**
   * Draws `style` now. False when only a React render can draw it: the view is
   * not mounted, or the change is to text, to borders that differ per side, or
   * to `pointerEvents`.
   */
  apply(style: unknown): boolean
}

/** One ref callback that fills `own` and the ref the caller passed. */
export function mergeRefs(own: { current: unknown }, outer: unknown): (value: unknown) => void {
  return value => {
    own.current = value
    if (typeof outer === 'function') (outer as (value: unknown) => void)(value)
    else if (outer !== null && typeof outer === 'object') (outer as { current: unknown }).current = value
  }
}

export function useDirectStyle(): DirectStyle {
  const ref = useRef<NativeHandle | null>(null)
  const drawn = useRef<{ style: unknown; host: HostStyle | undefined }>({ style: undefined, host: undefined })
  const api = useRef<DirectStyle | undefined>(undefined)
  api.current ??= {
    ref: ref,
    rendered(style) {
      drawn.current = { style: style, host: undefined }
    },
    apply(style) {
      const view = ref.current?.native ?? null
      if (view === null) return false
      const current = drawn.current
      const previous = (current.host ??= hostStyle(current.style))
      const next = hostStyle(style)
      if (next === previous) return true
      if (next.pointerEvents !== previous.pointerEvents) return false
      if (next.borders !== undefined || previous.borders !== undefined) {
        if (JSON.stringify(next.borders) !== JSON.stringify(previous.borders)) return false
      }
      if (!sameRecord(next.text, previous.text)) return false

      ;(viewPropsSetters.style as Setter)(view, next.style, previous.style)
      let moved = false
      if (!sameRecord(next.layout, previous.layout)) {
        ;(viewPropsSetters.layout as Setter)(view, next.layout, previous.layout)
        moved = true
      }
      if (!sameExtras(next.extras, previous.extras)) {
        applyExtras(view, next.extras, previous.extras)
        moved = true
      } else if (next.extras?.origin !== previous.extras?.origin) {
        // A transform about a point changes no layout.
        applyOrigin(view, next.extras?.origin)
      }
      drawn.current = { style: style, host: next }
      if (moved) requestLayout()
      return true
    },
  }
  return api.current
}
