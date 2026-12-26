/** Browsers without `requestIdleCallback` wait this long after the page has loaded. */
const FALLBACK_DELAY_MS = 1000;

/**
 * Runs `load` once the page has loaded and gone idle.
 *
 * So the overlay chunk costs the first page nothing, and is there before most
 * visitors reach for an overlay: its arrival replaces what is inside every closed
 * one, which should not happen while they use it. A finger also gives no warning
 * before it taps, as a hovering mouse does. Skipped when the visitor asked their
 * browser to save data. Returns a cancel.
 */
export function preloadWhenIdle(load: () => void): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  if (typeof window.addEventListener !== "function") return () => {};
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (connection?.saveData) return () => {};

  let cancel = () => {};
  const schedule = () => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(load);
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = setTimeout(load, FALLBACK_DELAY_MS);
      cancel = () => clearTimeout(id);
    }
  };
  if (document.readyState === "complete") {
    schedule();
  } else {
    window.addEventListener("load", schedule, { once: true });
    cancel = () => window.removeEventListener("load", schedule);
  }
  return () => cancel();
}
