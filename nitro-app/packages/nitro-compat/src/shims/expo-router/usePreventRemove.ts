/**
 * Expo Router's `usePreventRemove`, on React Navigation's `beforeRemove`.
 *
 * React Navigation's own hook has another contract: it returns nothing, and its callback is given
 * the blocked action to dispatch again. A screen written for Expo Router calls what the hook
 * returns before it leaves on purpose (a save, a delete), and calls `repeat` when the user
 * confirms leaving:
 *
 *     const allowLeaving = usePreventRemove(changed, ({ repeat }) => confirmDiscard(repeat))
 *     // saved:
 *     allowLeaving()
 *     router.back()
 *
 * As in Expo Router, once `allowLeaving` or `repeat` has been called the screen is not held again
 * until `preventRemove` changes.
 *
 * `beforeRemove` alone is not enough here. `router.replace` is a push, and the old screen is taken
 * out from under the new one 600 ms later (`replaceTop`), so the screen would be asked with its
 * replacement already over it. `askBeforeRemoving` asks first, and `withoutAsking` then takes the
 * screen out.
 */
import { useCallback, useId, useLayoutEffect, useRef } from 'react'
import { useNavigation, useRoute, type NavigationAction } from '@react-navigation/core'

export interface PreventRemoveEvent {
  data: { action: NavigationAction }
  /** Lets the screen go, and does again what was blocked. */
  repeat: () => void
}

export interface PreventRemoveOptions {
  /** Taken so a screen's code compiles. Nothing here preloads a screen, so it changes nothing. */
  preventInPreloadedRoutes?: boolean
}

/** A mounted use of the hook that holds its screen now. */
interface Holder {
  routeKey: string
  ask(action: NavigationAction, again: () => void): void
}

const holders = new Map<string, Holder>()
const listeners = new Set<() => void>()
/** The routes being taken out by `withoutAsking`. */
let leaving: ReadonlySet<string> = new Set()
/** The `beforeRemove` events that have been answered. Each hook on a screen hears of the same one. */
const answered = new WeakSet<object>()

function setHolder(id: string, holder: Holder | undefined): void {
  const before = holders.size
  if (holder === undefined) holders.delete(id)
  else holders.set(id, holder)
  if ((before > 0) === (holders.size > 0)) return
  for (const listener of [...listeners]) listener()
}

/**
 * Whether a mounted screen is holding its removal now. NitroUI's native stack pops a screen before
 * navigation hears of it, so nothing can hold its back button or iOS's swipe: the screen is asked
 * once it is off the native stack. Android's system Back can be taken first (`onAndroidBackPress`):
 * an app that sends it through navigation while this is true gets the screen's question in place
 * of the pop.
 */
export function isRemovalPrevented(): boolean {
  return holders.size > 0
}

/** Calls back when `isRemovalPrevented` changes. Returns what removes the listener. */
export function subscribeRemovalPrevented(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * Asks the screens that hold their removal, before anything moves. `routeKeys` are the routes about
 * to go, the ones to ask first at the front. The first route that is held is asked, with `action`
 * as what was blocked and `again` as what its `repeat` does. True when one was, and nothing is to
 * be removed.
 *
 * A screen can be held more than once, by two forms on it. Each is asked, and the screen goes when
 * the last has let it: `again` has to ask here too, for the ones that have not.
 */
export function askBeforeRemoving(routeKeys: readonly string[], action: NavigationAction, again: () => void): boolean {
  for (const routeKey of routeKeys) {
    const held = [...holders].filter(([, holder]) => holder.routeKey === routeKey)
    for (const [id, holder] of held) {
      holder.ask(action, again)
      // It let go inside its callback, and `again` has asked the rest.
      if (holders.get(id) !== holder) break
    }
    if (held.length > 0) return true
  }
  return false
}

/** Runs `remove`, which takes out `routeKeys`: they have been asked already, or let go. */
export function withoutAsking(routeKeys: readonly string[], remove: () => void): void {
  const before = leaving
  leaving = new Set(routeKeys)
  try {
    remove()
  } finally {
    leaving = before
  }
}

/**
 * Holds the screen while `preventRemove` is true: an action that would remove it is blocked, and
 * `callback` is told. Returns what stops holding it, until `preventRemove` changes.
 */
export function usePreventRemove(
  preventRemove: boolean,
  callback?: (event: PreventRemoveEvent) => void,
  _options?: PreventRemoveOptions,
): () => void {
  const id = useId()
  const navigation = useNavigation()
  const { key: routeKey } = useRoute()
  // Read when a removal is asked for, which is after the render that last set it.
  const latest = useRef(callback)
  useLayoutEffect(() => {
    latest.current = callback
  })

  const allowLeaving = useCallback(() => setHolder(id, undefined), [id])

  useLayoutEffect(() => {
    if (!preventRemove) return
    setHolder(id, {
      routeKey: routeKey,
      ask(action, again) {
        latest.current?.({
          data: { action: action },
          repeat() {
            allowLeaving()
            again()
          },
        })
      },
    })
    return () => setHolder(id, undefined)
  }, [id, routeKey, preventRemove, allowLeaving])

  useLayoutEffect(() => navigation.addListener('beforeRemove' as never, ((event: { preventDefault(): void; data: { action: NavigationAction } }) => {
    if (leaving.has(routeKey) || answered.has(event)) return
    const { action } = event.data
    // Sent again, the action passes over this screen: React Navigation notes on it which screens
    // it has asked. So whoever else holds the screen is asked here first.
    const again = () => {
      if (!askBeforeRemoving([routeKey], action, again)) navigation.dispatch(action)
    }
    if (!askBeforeRemoving([routeKey], action, again)) return
    answered.add(event)
    event.preventDefault()
  }) as never), [routeKey, navigation])

  return allowLeaving
}
