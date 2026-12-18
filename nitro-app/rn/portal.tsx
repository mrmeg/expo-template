/**
 * Draws children over the whole window, above the navigator, tab bar and
 * headers, while keeping them in the React tree that rendered them (so they
 * keep their contexts).
 *
 * It is a React portal into a NitroUI view added straight to the window's
 * view controller. NitroUI has portals for its own `List` rows but exports
 * neither the renderer context nor a public overlay, so this reaches the
 * renderer context by path; see `host.ts` for why the version is pinned.
 */
import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'
import { getViewLayoutNode, useRootContext, ViewControllerContext } from 'nitro-ui-renderer'
import { Application, type View as NativeView, type ViewController } from 'nitro-ui-renderer/hybrids'
import { RendererContext } from '../node_modules/nitro-ui-renderer/src/contexts/RendererContext'
import { addLayoutRoot } from './direct'
import { getWindowController } from './window'

/**
 * The view controller overlays draw over. A screen presented as a native modal
 * sits above the window's controller, so it provides its own.
 */
export const OverlayControllerContext = createContext<ViewController | undefined>(undefined)

let nextKey = 1

interface OverlayRoot {
  view: NativeView
  /** What React portals into. One object for the root's life: React remounts a portal whose container is a new one. */
  container: { rootView: NativeView }
  key: string
}

export interface WindowPortalProps {
  children: ReactNode
  /** False lets touches fall through to the app, for content that only shows (a toast). */
  interactive?: boolean
}

export function WindowPortal({ children, interactive = true }: WindowPortalProps) {
  const renderer = useContext(RendererContext)
  const scoped = useContext(OverlayControllerContext)
  const closest = useRootContext()
  const controller = scoped ?? getWindowController() ?? closest
  const [root, setRoot] = useState<OverlayRoot | undefined>(undefined)

  useLayoutEffect(() => {
    const view = Application.createView()
    const node = getViewLayoutNode(view)
    const fit = () => {
      const frame = controller.view.getFrame()
      nitroLayout.NLSetWidth(node, frame.width, nitroLayout.NLPoint)
      nitroLayout.NLSetHeight(node, frame.height, nitroLayout.NLPoint)
    }
    fit()
    controller.view.appendChild(view)
    const unlist = addLayoutRoot(view)
    const size = controller.addOnSizeChangedListener(() => {
      fit()
      setRoot(current => (current === undefined ? current : { ...current }))
    })
    setRoot({ view: view, container: { rootView: view }, key: `rn-overlay-${nextKey++}` })
    return () => {
      size.remove()
      unlist()
      setRoot(undefined)
      // React removes the portal's children first; the root view goes after that commit.
      queueMicrotask(() => controller.view.removeChild(view))
    }
  }, [controller])

  useLayoutEffect(() => {
    if (root !== undefined) root.view.isUserInteractionEnabled = interactive
  }, [root, interactive])

  if (root === undefined || renderer === undefined) return null
  // Inside the overlay, safe-area and keyboard insets are the covered controller's, not the screen's that opened it.
  return renderer.createPortal(
    <ViewControllerContext.Provider value={controller}>{children}</ViewControllerContext.Provider>,
    root.container,
    root.key,
  )
}
