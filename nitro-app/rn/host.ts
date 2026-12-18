/**
 * Adds one prop, `rn`, to every NitroUI host view. It carries the layout that
 * React Native has and NitroUI's `layout` prop does not: `flexBasis`,
 * `display: "none"` and a border width per side, and the transform that
 * `transformOrigin` asks for.
 *
 * NitroUI's layout engine supports all three; only its props leave them out.
 * A prop setter runs while React commits, before the layout pass, which an
 * effect would miss. The setter table is not part of NitroUI's public API, so
 * this file is the one place that reaches inside the renderer, and the reason
 * `nitro-ui-renderer` is pinned to an exact version.
 */
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import { getViewLayoutNode } from 'nitro-ui-renderer'
import { viewRegistry } from '../node_modules/nitro-ui-renderer/src/ViewRegistry'
import type { BorderEdges } from './style'

export interface HostExtras {
  /** Points, or `NaN` for auto. Undefined leaves what `flex` set. */
  flexBasis: number | undefined
  /** The `flex` value of the same style, to restore the basis NitroUI derives from it. */
  flex: number
  hidden: boolean
  borders: BorderEdges | undefined
  /** The whole transform, when `transformOrigin` is not the centre. */
  origin: OriginTransform | undefined
}

/** A transform about a point of the view: `x` and `y` are fractions of its width and height. */
export interface OriginTransform {
  x: number
  y: number
  translateX: number
  translateY: number
  scaleX: number
  scaleY: number
  rotate: number
}

const origins = new WeakMap<NativeView, OriginTransform>()

/**
 * NitroUI scales and rotates a view about its centre. The same transform about
 * another point is that one plus a shift, which depends on the view's size, so
 * it is set again when the size changes (`useTransformOrigin` in `View.tsx`).
 */
export function placeAboutOrigin(view: NativeView): void {
  const origin = origins.get(view)
  if (origin === undefined) return
  const frame = view.getFrame()
  const x = (origin.x - 0.5) * frame.width
  const y = (origin.y - 0.5) * frame.height
  const radians = (origin.rotate * Math.PI) / 180
  const scaledX = x * origin.scaleX
  const scaledY = y * origin.scaleY
  const movedX = scaledX * Math.cos(radians) - scaledY * Math.sin(radians)
  const movedY = scaledX * Math.sin(radians) + scaledY * Math.cos(radians)
  view.setTranslation(origin.translateX + x - movedX, origin.translateY + y - movedY, 0)
}

/** Sets or clears a view's transform origin. Call after its `style`, which sets the plain translation. */
export function applyOrigin(view: NativeView, origin: OriginTransform | undefined): void {
  if (origin === undefined) {
    origins.delete(view)
    return
  }
  origins.set(view, origin)
  placeAboutOrigin(view)
}

export function applyExtras(view: NativeView, next: HostExtras | undefined, previous: HostExtras | undefined): void {
  const node = getViewLayoutNode(view)

  const basis = next?.flexBasis
  const previousBasis = previous?.flexBasis
  if (basis !== undefined) {
    nitroLayout.NLSetFlexBasis(node, basis)
  } else if (previousBasis !== undefined) {
    const flex = next?.flex ?? previous?.flex ?? 0
    nitroLayout.NLSetFlexBasis(node, flex > 0 ? 0 : Number.NaN)
  }

  const hidden = next?.hidden === true
  if (hidden !== (previous?.hidden === true)) {
    nitroLayout.NLSetHidden(node, hidden)
    view.setHidden(hidden)
  }

  const borders = next?.borders
  if (borders !== undefined) {
    nitroLayout.NLSetBorder(node, nitroLayout.NLTop, borders.top)
    nitroLayout.NLSetBorder(node, nitroLayout.NLRight, borders.right)
    nitroLayout.NLSetBorder(node, nitroLayout.NLBottom, borders.bottom)
    nitroLayout.NLSetBorder(node, nitroLayout.NLLeft, borders.left)
  } else if (previous?.borders !== undefined) {
    // A uniform width in the next style differs from none before, so `layout` sets it after this.
    nitroLayout.NLSetBorder(node, nitroLayout.NLTop, 0)
    nitroLayout.NLSetBorder(node, nitroLayout.NLRight, 0)
    nitroLayout.NLSetBorder(node, nitroLayout.NLBottom, 0)
    nitroLayout.NLSetBorder(node, nitroLayout.NLLeft, 0)
  }

  if (next?.origin !== previous?.origin) applyOrigin(view, next?.origin)
}

type Setter = (view: NativeView, value: unknown, previous?: unknown) => void

let installed = false

/**
 * Installs the `rn` setter on every registered host view. Call after every
 * host view module has been imported, and before the first render.
 */
export function installHostExtras(): void {
  if (installed) return
  installed = true
  const tables = viewRegistry.propSetters as Record<string, Record<string, Setter> | undefined>
  const patched = new Set<object>()
  for (const type in tables) {
    const table = tables[type]
    if (table === undefined || patched.has(table)) continue
    patched.add(table)
    table.rn = applyExtras as Setter
  }
}

declare module 'nitro-ui-renderer' {
  interface ViewPropsExtension {
    /** React Native layout that NitroUI's `layout` prop leaves out. Applied after `layout`. */
    rn?: HostExtras
  }
}
