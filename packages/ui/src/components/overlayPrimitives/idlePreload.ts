/** Browsers without `requestIdleCallback` wait this long after the page has loaded. */
const FALLBACK_DELAY_MS = 1000;

/**
 * Runs `load` once the page has loaded and gone idle, on touch screens only.
 *
 * A mouse gives a warning before it presses: hovering a trigger starts the overlay
 * chunk. A finger does not, so the first tap would wait for the download. Skipped
 * when the visitor asked their browser to save data. Returns a cancel.
 */
export function preloadWhenIdle(load: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  if (!window.matchMedia("(hover: none)").matches) return () => {};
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
