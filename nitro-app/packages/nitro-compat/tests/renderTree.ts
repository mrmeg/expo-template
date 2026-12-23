/**
 * Renders a React tree with no screen, so a test can run hooks and components. Host elements
 * become plain objects; updates and effects are flushed before `mountTree` and `rerender` return.
 */
import { createRequire } from 'node:module'
import { createContext, type ReactNode } from 'react'

// `react-reconciler` as `nitro-ui-renderer` resolves it, so it runs on this app's one React.
const appRequire = createRequire(import.meta.url)
const Reconciler = appRequire(
  appRequire.resolve('react-reconciler', { paths: [appRequire.resolve('nitro-ui-renderer')] }),
) as typeof import('react-reconciler')

interface Host {
  children: unknown[]
}

const reconciler = Reconciler({
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  isPrimaryRenderer: false,
  createInstance: (type, props) => ({ type, props, children: [] as unknown[] }),
  createTextInstance: text => ({ text }),
  appendInitialChild: (parent: Host, child: unknown) => { parent.children.push(child) },
  appendChild: (parent: Host, child: unknown) => { parent.children.push(child) },
  appendChildToContainer: (container: Host, child: unknown) => { container.children.push(child) },
  removeChild: (parent: Host, child: unknown) => {
    const index = parent.children.indexOf(child)
    if (index !== -1) parent.children.splice(index, 1)
  },
  removeChildFromContainer: (container: Host, child: unknown) => {
    const index = container.children.indexOf(child)
    if (index !== -1) container.children.splice(index, 1)
  },
  insertBefore: () => {},
  insertInContainerBefore: () => {},
  commitUpdate: (instance: { props: unknown }, _type: unknown, _oldProps: unknown, newProps: unknown) => {
    instance.props = newProps
  },
  commitTextUpdate: () => {},
  finalizeInitialChildren: () => false,
  prepareForCommit: () => null,
  resetAfterCommit: () => {},
  getRootHostContext: () => ({}),
  getChildHostContext: () => ({}),
  shouldSetTextContent: () => false,
  getPublicInstance: (instance: unknown) => instance,
  clearContainer: (container: Host) => { container.children.length = 0 },
  preparePortalMount: () => {},
  scheduleTimeout: setTimeout,
  cancelTimeout: clearTimeout,
  noTimeout: -1,
  getCurrentUpdatePriority: () => 2,
  setCurrentUpdatePriority: () => {},
  resolveUpdatePriority: () => 2,
  maySuspendCommit: () => false,
  preloadInstance: () => true,
  startSuspendingCommit: () => {},
  suspendInstance: () => {},
  waitForCommitToBeReady: () => null,
  NotPendingTransition: null,
  HostTransitionContext: createContext(null) as never,
  resetFormInstance: () => {},
  requestPostPaintCallback: () => {},
  shouldAttemptEagerTransition: () => false,
  trackSchedulerEvent: () => {},
  resolveEventType: () => null,
  resolveEventTimeStamp: () => -1.1,
  detachDeletedInstance: () => {},
})

export function mountTree(element: ReactNode) {
  const container: Host = { children: [] }
  const root = reconciler.createContainer(container, 0, null, false, null, '', () => {}, () => {}, () => {}, null)
  const update = (next: ReactNode) => {
    reconciler.flushSyncFromReconciler(() => {
      reconciler.updateContainer(next, root, null, () => {})
    })
  }
  update(element)
  return {
    /** What was rendered: host elements as `{ type, props, children }`. */
    container: container,
    rerender: update,
    unmount: () => update(null),
  }
}
