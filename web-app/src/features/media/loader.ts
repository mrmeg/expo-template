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
 * lives in the browser), so the library's own list queries, sent with the
 * visitor's token once the session is known, say the rest: signed out,
 * access denied, an error, or the files (`MediaLibrary.tsx`).
 */
import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'

/** What the server can say: whether storage is configured. */
export type MediaStorageStatus =
  /** Storage env is missing: every `/api/media/*` call answers 503. */
  | { status: 'disabled'; missing: string[] }
  | { status: 'configured' }
  /** The server function could not be reached (a client navigation only). */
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
    return { status: 'error', message: error instanceof Error ? error.message : String(error) }
  }
}
