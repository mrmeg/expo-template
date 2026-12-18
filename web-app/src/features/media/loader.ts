/**
 * Which state the Media page starts in.
 *
 * The route's loader asks the server whether media storage is configured:
 * `server/media/config.ts`, the same check `/api/media/*` answers 503
 * `media-disabled` from. For a server render that runs in-process; on a
 * client navigation it is one call to the server function, so a page without
 * storage never sends the media API a request that can only fail.
 *
 * With storage configured, the server cannot tell who is asking (the token
 * lives in the browser), so the page itself asks `/api/media/list` for one
 * item with the visitor's token and reads the answer with the shared
 * `toMediaError`: signed out, access denied, an error, or reachable. That one
 * request is all it sends. Listing, signed URLs, uploads and deletes belong to
 * the shared media client (`@mrmeg/expo-media/client`,
 * `client/features/media/mediaClient.ts`), which does not load in this build
 * yet; see `MediaPage.tsx`.
 */
import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'

import { getAuthProvider } from '@/client/features/auth/provider'
import { MEDIA_BASE_PATH } from '@/client/features/media/mediaOrigin'
import { authenticatedFetch, getAuthData } from '@/client/lib/api/authenticatedFetch'
import { toMediaError } from '@mrmeg/expo-media'

/** What the server can say: whether storage is configured. */
export type MediaStorageStatus =
  /** Storage env is missing: every `/api/media/*` call answers 503. */
  | { status: 'disabled'; missing: string[] }
  | { status: 'configured' }
  /** The server function could not be reached (a client navigation only). */
  | { status: 'error'; message: string }

/** What the browser learns by asking with its session. */
export type MediaProbeStatus =
  | { status: 'disabled'; missing: string[] }
  | { status: 'reachable' }
  | { status: 'signed_out' }
  | { status: 'denied'; message: string }
  | { status: 'error'; message: string }

const getMediaStorageStatus = createServerFn({ method: 'GET' }).handler(async (): Promise<MediaStorageStatus> => {
  // The env can change between deploys; the answer is never stored.
  setResponseHeader('Cache-Control', 'no-store')
  const { getMissingMediaStorageEnv } = await import('@/server/media/config')
  const missing = getMissingMediaStorageEnv()
  return missing.length > 0 ? { status: 'disabled', missing } : { status: 'configured' }
})

export async function loadMediaStorageStatus(): Promise<MediaStorageStatus> {
  try {
    return await getMediaStorageStatus()
  } catch (error) {
    return { status: 'error', message: messageOf(error) }
  }
}

/** One item is enough to learn which state applies. */
const PROBE_PATH = `${MEDIA_BASE_PATH}/list?limit=1`

/** Asks `/api/media/list` once, with the visitor's token, and names the state its answer means. */
export async function probeMediaStatus(): Promise<MediaProbeStatus> {
  try {
    const { token } = await getAuthData()
    const response = await authenticatedFetch(PROBE_PATH, { method: 'GET', token })
    if (response.ok) return { status: 'reachable' }
    const { problem, message } = await toMediaError(response)
    switch (problem.kind) {
      case 'disabled':
        return { status: 'disabled', missing: problem.missing ?? [] }
      case 'unauthorized':
        // Signing in is the way past a 401 only when there is a sign-in.
        return getAuthProvider() !== null ? { status: 'signed_out' } : { status: 'denied', message }
      case 'forbidden':
        return { status: 'denied', message }
      default:
        return { status: 'error', message }
    }
  } catch (error) {
    return { status: 'error', message: messageOf(error) }
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
