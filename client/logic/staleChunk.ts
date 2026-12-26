/**
 * Stale chunks: a page that was open across a deploy asks for a lazy chunk
 * whose hashed name the new build no longer serves. Only a new document fixes
 * it, so the root error boundary reloads the page, once
 * (`client/features/app/RootErrorBoundary.tsx`).
 *
 * This module only decides. The browser is passed in, so nothing here touches
 * `window` or storage, on the server or at import.
 */

/** `sessionStorage` key for the last reload made for a stale chunk in this tab. */
export const STALE_CHUNK_RELOAD_KEY = "stale-chunk-reload";

/** At most one automatic reload per tab in this window, whatever failed. */
export const STALE_CHUNK_RELOAD_WINDOW_MS = 60_000;

/** Thrown by Expo's chunk loader when the script request fails (`fetchThenEval.web.ts`). */
const CHUNK_REQUEST_ERROR_NAME = "AsyncRequireError";

/**
 * The failures that carry no name of their own. `staleChunk.test.ts` fails if
 * the installed Metro runtime or Expo stops wording them this way.
 */
const CHUNK_MESSAGES = [
  // Metro's `require`: a chunk from another build ran, and the module id is not in it.
  /Requiring unknown module "/,
  // Expo's chunk loader: the script loaded but registered nothing, as when a
  // host answers a missing file with an HTML page.
  /^Chunk \S+ did not finish registering its modules\./,
];

/**
 * True for the errors a missing or mismatched Metro chunk throws. Webpack's
 * `ChunkLoadError` is left out on purpose: in a Metro app it can only come from
 * a third-party script loading its own files, which this app's deploy did not
 * make stale.
 */
export function isStaleChunkError(error: unknown): error is Error {
  if (typeof error !== "object" || error === null) return false;
  const { name, message } = error as { name?: unknown; message?: unknown };
  if (name === CHUNK_REQUEST_ERROR_NAME) return true;
  return typeof message === "string" && CHUNK_MESSAGES.some((pattern) => pattern.test(message));
}

export interface StaleChunkEnvironment {
  /** A getter, because reading `window.sessionStorage` itself throws where storage is blocked. */
  storage: () => Pick<Storage, "getItem" | "setItem">;
  isOnline: () => boolean;
  now: () => number;
}

interface ReloadRecord {
  at: number;
  /** The message that led to the reload; it names the chunk or the module. */
  failure: string;
}

/**
 * Records a reload for `error`, so that the next document does not make another
 * one. False when the record did not stick.
 */
export function recordStaleChunkReload(error: Error, env: StaleChunkEnvironment): boolean {
  try {
    const record: ReloadRecord = { at: env.now(), failure: error.message };
    const value = JSON.stringify(record);
    const storage = env.storage();
    storage.setItem(STALE_CHUNK_RELOAD_KEY, value);
    return storage.getItem(STALE_CHUNK_RELOAD_KEY) === value;
  } catch {
    return false;
  }
}

/**
 * Whether to reload the page for `error` without asking, recording the reload
 * when the answer is yes. No when:
 *
 * - the error is not a stale chunk;
 * - the browser is offline: the reload would replace the app with the browser's
 *   own offline page;
 * - this tab already reloaded for the same failure, or for any stale chunk in
 *   the last minute: the reload did not help, so the deploy is broken. The
 *   window alone would still loop if each load took over a minute to fail;
 * - the record cannot be written, since nothing could then stop a loop.
 */
export function claimStaleChunkReload(error: unknown, env: StaleChunkEnvironment): boolean {
  if (!isStaleChunkError(error) || !env.isOnline()) return false;
  try {
    const stored = env.storage().getItem(STALE_CHUNK_RELOAD_KEY);
    if (stored !== null) {
      const last = JSON.parse(stored) as ReloadRecord;
      if (last.failure === error.message) return false;
      if (env.now() - last.at < STALE_CHUNK_RELOAD_WINDOW_MS) return false;
    }
  } catch {
    return false;
  }
  return recordStaleChunkReload(error, env);
}
