/**
 * Server-side availability probe for Media Lab fixtures.
 *
 * Generated fixtures are checked directly on disk under `<repo>/public/`, so
 * missing generated files never emit browser 404 console errors. Remote streams
 * are probed in Node (HEAD with a 1-byte ranged GET fallback), avoiding CORS
 * and 404 noise in the browser console while still reporting real reachability.
 */
import { createServerFn } from '@tanstack/react-start'

import { GENERATED_URL_PREFIX, MEDIA_FIXTURES } from './mediaFixtures'
import type { ProbeResult } from './types'

const PROBE_TIMEOUT_MS = 3500
const MAX_IN_FLIGHT = 6

async function probeRemote(url: string): Promise<ProbeResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
  const { signal } = controller

  try {
    try {
      const head = await fetch(url, { method: 'HEAD', signal })
      if (head.ok) return 'available'
    } catch {
      // Fall through to ranged GET.
    }

    try {
      const ranged = await fetch(url, { headers: { Range: 'bytes=0-0' }, signal })
      if (ranged.ok) return 'available'
      return 'unreachable'
    } catch {
      return 'unreachable'
    }
  } finally {
    clearTimeout(timer)
    controller.abort()
  }
}

export const probeMediaAvailability = createServerFn({ method: 'GET' }).handler(async (): Promise<Record<string, ProbeResult>> => {
  const { existsSync } = await import('node:fs')
  const { dirname, resolve } = await import('node:path')
  const { fileURLToPath } = await import('node:url')

  const here = dirname(fileURLToPath(import.meta.url))
  const publicDir = resolve(here, '../../../../public')

  const results: Record<string, ProbeResult> = {}
  const remoteQueue: Array<{ id: string; url: string }> = []

  for (const fixture of MEDIA_FIXTURES) {
    if (fixture.tier === 'core' || fixture.intentionallyMissing) continue
    if (fixture.tier === 'generated') {
      const rel = fixture.source.startsWith(GENERATED_URL_PREFIX)
        ? fixture.source.slice(1)
        : fixture.source.replace(/^\/+/, '')
      results[fixture.id] = existsSync(resolve(publicDir, rel)) ? 'available' : 'not-generated'
    } else if (fixture.tier === 'remote') {
      remoteQueue.push({ id: fixture.id, url: fixture.source })
    }
  }

  let next = 0
  const worker = async () => {
    while (next < remoteQueue.length) {
      const item = remoteQueue[next]
      next += 1
      if (item === undefined) break
      results[item.id] = await probeRemote(item.url)
    }
  }

  await Promise.all(Array.from({ length: Math.min(MAX_IN_FLIGHT, remoteQueue.length) }, worker))
  return results
})
