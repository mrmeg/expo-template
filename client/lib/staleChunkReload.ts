/**
 * The browser side of `client/logic/staleChunk.ts`, for the root error
 * boundary. Web only: native ships every chunk inside the app, so the same
 * error there is an ordinary crash.
 */
import { Platform } from "react-native";
import {
  claimStaleChunkReload,
  isStaleChunkError,
  recordStaleChunkReload,
  type StaleChunkEnvironment,
} from "@/client/logic/staleChunk";

const browser: StaleChunkEnvironment = {
  storage: () => window.sessionStorage,
  isOnline: () => navigator.onLine !== false,
  now: () => Date.now(),
};

/** Errors this document is already reloading for. */
const claimed = new WeakSet<Error>();

export function isChunkFailure(error: unknown): boolean {
  return Platform.OS === "web" && isStaleChunkError(error);
}

/** True when the caller should reload the page for `error` now. The same error gets the same yes twice. */
export function claimReloadFor(error: Error): boolean {
  if (claimed.has(error)) return true;
  if (!isChunkFailure(error) || !claimStaleChunkReload(error, browser)) return false;
  claimed.add(error);
  return true;
}

/** True once `claimReloadFor` said yes: the failure is handled, so it is not reported. */
export function isReloadingFor(error: Error): boolean {
  return claimed.has(error);
}

/**
 * For a reload the user asked for, which no guard holds back. False while
 * offline: the page would be lost to the browser's offline page.
 */
export function allowRetryReload(error: Error): boolean {
  if (!browser.isOnline()) return false;
  recordStaleChunkReload(error, browser);
  return true;
}
