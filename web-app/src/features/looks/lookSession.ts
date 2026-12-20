/**
 * Claims a gallery look on `<html data-look>` while `/looks/$id` is mounted,
 * loading its web font stylesheet (e.g. Meridian's Geist Mono) first and
 * restoring the visitor's app style on unmount.
 *
 * Uses a generation counter like `client/showcase/looks/lookSession.ts`, so
 * moving directly from one look to another never flashes the base look or lets
 * a stale font load overwrite the newer claim.
 */
import type { DemoLook } from '@/client/showcase/looks'

import { setPreviewLook } from '@mrmeg/web-ui/ssr'

const STYLESHEET_TIMEOUT_MS = 4000

function ensureStylesheet(id: string, href: string): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve()
  if (document.getElementById(id)) return Promise.resolve()
  return new Promise((resolve) => {
    const link = document.createElement('link')
    link.id = id
    link.rel = 'stylesheet'
    link.href = href
    link.onload = () => resolve()
    link.onerror = () => resolve()
    document.head.appendChild(link)
    setTimeout(resolve, STYLESHEET_TIMEOUT_MS)
  })
}

let generation = 0

export function claimPreviewLook(demo: DemoLook): () => void {
  const mine = ++generation
  let released = false

  // Apply immediately so the page switches on the first frame, and load any
  // optional Google Fonts stylesheet (Meridian's Geist Mono) alongside.
  setPreviewLook(demo.look.id)

  if (demo.fonts) {
    void ensureStylesheet(demo.fonts.webStylesheet.id, demo.fonts.webStylesheet.href).then(() => {
      if (generation !== mine || released) return
      setPreviewLook(demo.look.id)
    })
  }

  return () => {
    released = true
    if (generation !== mine) return
    setPreviewLook(null)
  }
}
