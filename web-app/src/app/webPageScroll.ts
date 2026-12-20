/**
 * Web document scrolling for the shell, wired to the shared page-scroll state
 * machine (`client/logic/navigation/pageScroll.ts`).
 *
 * - Per-route scroll offsets: pushed screens start at top, back/forward
 *   restores where the screen was left, following lazy chunks with a
 *   ResizeObserver up to 1s.
 * - Auto-hiding top bar and sticky stack headers on scroll down, revealing on
 *   scroll up, toggled through `<html data-web-top-bar="hidden">` without
 *   React re-renders per scroll frame.
 * - Respects scroll locks (`overflow: hidden`, `position: fixed`, Radix
 *   `data-scroll-locked`).
 */
import { useLocation } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useState } from 'react'

import {
  createPageScrollController,
  isPageHeld,
  type PageScrollOptions,
} from '@/client/logic/navigation/pageScroll'

/** On `<html>` while the top bar (and sticky stack header) is slid away. */
export const WEB_TOP_BAR_HIDDEN_ATTRIBUTE = 'data-web-top-bar'

const RESTORE_WAIT_MS = 1000

function inBrowser(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined'
}

function maxScrollY(): number {
  return document.documentElement.scrollHeight - window.innerHeight
}

function setTopBarHidden(hidden: boolean): void {
  const root = document.documentElement
  if (hidden) root.setAttribute(WEB_TOP_BAR_HIDDEN_ATTRIBUTE, 'hidden')
  else root.removeAttribute(WEB_TOP_BAR_HIDDEN_ATTRIBUTE)
}

function pageHeld(): boolean {
  const { body, documentElement } = document
  return isPageHeld({
    rootOverflow: documentElement.style.overflow,
    bodyOverflow: body.style.overflow,
    bodyPosition: body.style.position,
    bodyScrollLocked: body.hasAttribute('data-scroll-locked'),
  })
}

function whenPageReleased(released: () => void): () => void {
  const observer = new MutationObserver(() => {
    if (pageHeld()) return
    observer.disconnect()
    released()
  })
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
  observer.observe(document.body, { attributes: true, attributeFilter: ['style', 'data-scroll-locked'] })
  return () => observer.disconnect()
}

function scrollToWhenTallEnough(target: number, done: () => void): () => void {
  window.scrollTo(0, target)
  if (target <= 0 || maxScrollY() >= target || typeof ResizeObserver === 'undefined') {
    done()
    return () => {}
  }
  const userInput = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const
  let observer: ResizeObserver | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  const cancel = () => {
    observer?.disconnect()
    observer = null
    if (timer !== null) clearTimeout(timer)
    timer = null
    for (const type of userInput) window.removeEventListener(type, finish)
  }
  function finish() {
    if (observer === null) return
    cancel()
    done()
  }
  observer = new ResizeObserver(() => {
    window.scrollTo(0, target)
    if (maxScrollY() >= target) finish()
  })
  observer.observe(document.body)
  timer = setTimeout(finish, RESTORE_WAIT_MS)
  for (const type of userInput) window.addEventListener(type, finish, { passive: true })
  return cancel
}

export function useWebPageScroll({ autoHideTopBar, pinned, revealZone }: PageScrollOptions): void {
  const pathname = useLocation({ select: location => location.pathname })
  const key = useLocation({ select: location => location.state.key ?? location.pathname })

  const [controller] = useState(() =>
    createPageScrollController(
      {
        scrollY: () => window.scrollY,
        maxScrollY,
        setTopBarHidden,
        held: pageHeld,
        restore: scrollToWhenTallEnough,
        whenReleased: whenPageReleased,
      },
      { autoHideTopBar, pinned, revealZone },
    ),
  )

  useEffect(() => {
    if (!inBrowser()) return
    const { history } = window
    const previousRestoration = history.scrollRestoration
    history.scrollRestoration = 'manual'

    const onPopState = () => controller.popState(window.location.pathname)
    let frame = 0
    const decideTopBar = () => {
      frame = 0
      controller.decideTopBar()
    }
    const onScroll = () => {
      controller.scrolled()
      if (!frame) frame = window.requestAnimationFrame(decideTopBar)
    }

    window.addEventListener('popstate', onPopState)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
      controller.dispose()
      history.scrollRestoration = previousRestoration
      setTopBarHidden(false)
    }
  }, [controller])

  useEffect(() => {
    if (!inBrowser()) return
    controller.setOptions({ autoHideTopBar, pinned, revealZone })
  }, [controller, autoHideTopBar, pinned, revealZone])

  useLayoutEffect(() => {
    if (!inBrowser()) return
    controller.routeChanged({ key, path: pathname }, new Set([key]))
  }, [controller, key, pathname])
}
