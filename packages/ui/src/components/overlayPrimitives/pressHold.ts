/** A touch screen can send the click a moment after the finger lifts. */
const SETTLE_MS = 80;
/** A press whose end never came (the window lost it) stops counting. */
const LONGEST_PRESS_MS = 2000;

/**
 * Knows whether a pointer or key is down, so the overlay chunk's arrival can wait.
 *
 * The arrival replaces every fallback trigger with a new element. Between press and
 * release that loses the press: the browser sends a click only to an element that saw
 * both, and Space presses a button on release.
 */
export function createPressHold() {
  let settled: ReturnType<typeof setTimeout> | null = null;
  let watching = false;
  let waiting: (() => void)[] = [];

  const settle = () => {
    settled = null;
    const run = waiting;
    waiting = [];
    for (const resume of run) resume();
  };
  const settleIn = (ms: number) => {
    if (settled !== null) clearTimeout(settled);
    settled = setTimeout(settle, ms);
  };
  const down = () => settleIn(LONGEST_PRESS_MS);
  const up = () => {
    if (settled !== null) settleIn(SETTLE_MS);
  };
  const DOWN = ["pointerdown", "keydown"];
  const UP = ["pointerup", "pointercancel", "keyup"];

  return {
    /** Starts listening. Call it before a load can start. */
    watch() {
      if (watching || typeof document === "undefined" || typeof document.addEventListener !== "function") return;
      watching = true;
      for (const type of DOWN) document.addEventListener(type, down, true);
      for (const type of UP) document.addEventListener(type, up, true);
    },
    /** Stops listening and lets go of anything waiting. */
    stop() {
      if (watching) {
        watching = false;
        for (const type of DOWN) document.removeEventListener(type, down, true);
        for (const type of UP) document.removeEventListener(type, up, true);
      }
      if (settled !== null) {
        clearTimeout(settled);
        settle();
      }
    },
    /** Resolves when the press in progress is over, or null when there is none. */
    released(): Promise<void> | null {
      if (settled === null) return null;
      return new Promise((resolve) => waiting.push(resolve));
    },
  };
}
