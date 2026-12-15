/** Native bundles overlay primitives directly; nothing to preload. */
export function preloadOverlays(): Promise<void> {
  return Promise.resolve();
}
