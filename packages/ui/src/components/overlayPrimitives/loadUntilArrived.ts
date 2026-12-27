/**
 * Loads the overlay chunk for an overlay the app has already opened, and asks again
 * after a failure: when the network returns, and on each click.
 *
 * Such an overlay shows nothing until the chunk arrives, and its `open` stays `true`, so
 * pressing the app's button once more changes nothing the overlay could see. (A press
 * on the kit's own trigger loads by itself.) A click while a load is under way joins it.
 * Returns a stop, for when the chunk is there or the overlay is no longer wanted.
 */
export function loadUntilArrived(load: () => void): () => void {
  load();
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") return () => {};
  const again = () => load();
  window.addEventListener("online", again);
  // Capture: a handler on the page may stop the click. Enter and Space on a button click it too.
  window.addEventListener("click", again, true);
  return () => {
    window.removeEventListener("online", again);
    window.removeEventListener("click", again, true);
  };
}
