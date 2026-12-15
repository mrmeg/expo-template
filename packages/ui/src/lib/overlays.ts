import { preloadOverlays as preloadWebOverlays } from "../components/overlayPrimitives/lazyPart";

/**
 * Fetches the web overlay primitives chunk (`Dialog`, `AlertDialog`,
 * `Popover`, `DropdownMenu`, `Select`, `Tooltip`) before an overlay is
 * opened — for example, when a page is idle.
 *
 * Resolves once the chunk is ready. On failure, rejects with the load error
 * without triggering an unhandled rejection if the caller ignores the
 * returned promise, and leaves subsequent attempts free to retry.
 *
 * On native platforms overlays are bundled directly, so this resolves
 * immediately.
 */
export function preloadOverlays(): Promise<void> {
  return preloadWebOverlays();
}
