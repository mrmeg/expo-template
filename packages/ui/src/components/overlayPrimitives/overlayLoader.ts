/**
 * Shared loader for the web overlay primitives chunk.
 *
 * - Shares one in-flight request across concurrent callers and caches the
 *   resolved module once loaded.
 * - Never remembers a failed load: on rejection, clears the in-flight slot
 *   immediately so the next interaction tries again.
 * - Reports each failed attempt once via `onError`.
 * - Marks its own promise handled so fire-and-forget callers never trigger an
 *   unhandled rejection, while callers that `await` or `.catch()` still receive
 *   the rejection.
 */
export interface OverlayLoader<T> {
  /** Current loaded module, or `null` until a load succeeds. */
  getSnapshot: () => T | null;
  /** Subscribe to load completions (for `useSyncExternalStore`). */
  subscribe: (listener: () => void) => () => void;
  /**
   * Starts a load if none is in flight and none has succeeded yet.
   * Resolves with the module on success; rejects with the error on failure
   * (without an unhandled rejection if ignored).
   */
  load: () => Promise<T>;
}

export function createOverlayLoader<T>(
  loadModule: () => Promise<T>,
  onError?: (error: unknown) => void,
): OverlayLoader<T> {
  let loaded: T | null = null;
  let inFlight: Promise<T> | null = null;
  const listeners = new Set<() => void>();

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const load = (): Promise<T> => {
    if (loaded !== null) return Promise.resolve(loaded);
    if (inFlight !== null) return inFlight;

    let raw: Promise<T>;
    try {
      raw = loadModule();
    } catch (error) {
      raw = Promise.reject(error);
    }

    const attempt = raw.then(
      (mod) => {
        loaded = mod;
        if (inFlight === attempt) inFlight = null;
        notify();
        return mod;
      },
      (error) => {
        if (inFlight === attempt) inFlight = null;
        onError?.(error);
        throw error;
      },
    );

    // Mark the promise itself handled so callers that do not attach `.catch()`
    // never emit an unhandledRejection, while callers that await/catch it still
    // observe the rejection.
    attempt.catch(() => {});
    inFlight = attempt;
    return attempt;
  };

  return {
    getSnapshot: () => loaded,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load,
  };
}
