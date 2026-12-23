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
import { createContext, useContext, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { getViewLayoutNode, useRootContext, ViewControllerContext, type EdgeInsets } from 'nitro-ui-renderer'
import { Application, type View as NativeView, type ViewController } from 'nitro-ui-renderer/hybrids'
import { RendererContext } from 'nitro-ui-renderer-internal/RendererContext'
import { addLayoutRoot } from './direct'
import { SafeAreaFrameContext, SafeAreaInsetsContext } from './safeArea'
import { getWindowController } from './window'

/**
 * The view controller overlays draw over. A screen presented as a native modal
 * sits above the window's controller, so it provides its own.
 */
export const OverlayControllerContext = createContext<ViewController | undefined>(undefined)

const NO_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * The safe-area insets of what overlays cover: the window, or the native modal a screen is
 * presented in. Insets set for part of the tree (`SafeAreaInsetsContext`) do not change the
 * answer: those describe where a screen's content is, and an overlay covers the window whichever
 * screen opened it. A component that pads such an overlay from outside `WindowPortal` reads this.
 */
export function useOverlayInsets(): EdgeInsets {
  const scoped = useContext(OverlayControllerContext)
  const controller = scoped ?? getWindowController()
  const store = useMemo(() => {
    let snapshot = NO_INSETS
    return {
      read: () => {
        if (controller === undefined) return snapshot
        const now = controller.view.safeAreaInsets
        if (now.top !== snapshot.top || now.right !== snapshot.right || now.bottom !== snapshot.bottom || now.left !== snapshot.left) {
          snapshot = { top: now.top, right: now.right, bottom: now.bottom, left: now.left }
        }
        return snapshot
      },
      subscribe: (changed: () => void) => {
        if (controller === undefined) return () => {}
        const subscription = controller.addOnSafeAreaInsetsChangedListener(changed)
        return () => subscription.remove()
      },
    }
  }, [controller])
  return useSyncExternalStore(store.subscribe, store.read)
}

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
  // Inside the overlay, safe-area and keyboard insets are the covered controller's: not the screen's
  // that opened it, and not insets set for that screen's content.
  return renderer.createPortal(
    <ViewControllerContext.Provider value={controller}>
      <SafeAreaInsetsContext.Provider value={null}>
        <SafeAreaFrameContext.Provider value={null}>{children}</SafeAreaFrameContext.Provider>
      </SafeAreaInsetsContext.Provider>
    </ViewControllerContext.Provider>,
    root.container,
    root.key,
  )
}
