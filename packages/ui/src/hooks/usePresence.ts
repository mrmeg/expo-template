import { useCallback, useEffect, useState } from "react";

/**
 * How long past `exitMs` to wait before unmounting anyway. The transition-end
 * event is the real signal; this only covers an exit that never reports (no
 * visible change to transition, a platform that drops the event, or
 * Reanimated before 4.6, which has no `onCSSTransitionEnd` at all). Kept short
 * because an unmount it delays is not free: on iOS an invisible `Modal` blocks
 * touches for as long as it stays mounted.
 */
const EXIT_FALLBACK_MS = 100;

export interface Presence {
  /** Render the subtree. Stays `true` until the exit transition has ended. */
  mounted: boolean;
  /**
   * The subtree's resting state. `false` for the first frames after mounting
   * (so a transition has a start state to leave) and again from the moment
   * `present` turns false (so the exit transition runs while still mounted).
   */
  shown: boolean;
  /**
   * Pass to the animated `MotionView`'s `onTransitionEnd`. Stable across
   * renders. Ignored while `present` is true, so an enter transition ending
   * never unmounts anything.
   */
  onTransitionEnd: () => void;
}

interface PresenceState {
  /** The `present` this state was last adjusted for. */
  present: boolean;
  mounted: boolean;
  shown: boolean;
}

/**
 * Keeps a subtree mounted long enough to animate out, on every platform, with
 * no animation library in the shared code: the caller styles on `shown`, a
 * `transition*` style on a `MotionView` does the rest, and the view's own
 * transition-end event unmounts it.
 *
 * A timer alone is not enough: it starts when React renders, the transition
 * starts when the platform gets to it, and on Android a dialog was removed
 * with half its fade still to run. The timer here is only the fallback, at
 * `exitMs + 100` ms.
 *
 * A subtree that is present on the first render starts `shown`, so server
 * markup carries the final state and nothing animates during hydration. One
 * that mounts later starts hidden and is shown two frames after mounting, so
 * the platform has laid out the start state before the target replaces it.
 *
 * `exitMs <= 0` (reduce motion) unmounts in the same render `present` turns
 * false, and so does a close before the subtree was shown (within its two
 * enter frames).
 */
export function usePresence(present: boolean, exitMs: number): Presence {
  const [state, setState] = useState<PresenceState>(() => ({
    present,
    mounted: present,
    shown: present,
  }));

  // `present` changed: adjust while rendering, so the first commit after the
  // change already carries the start state (hidden) or the exit target. A
  // close before the enter frames have shown it has nothing to animate out
  // (no transition runs, so no end event comes), so it unmounts at once.
  if (state.present !== present) {
    setState(
      present
        ? { present, mounted: true, shown: false }
        : { present, mounted: exitMs > 0 && state.mounted && state.shown, shown: false },
    );
  }

  // Enter: two frames, the first commits the start state, the second makes
  // sure the platform has laid it out before the target state replaces it.
  const needsShow = present && !state.shown;
  useEffect(() => {
    if (!needsShow) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        setState((current) => (current.present ? { ...current, shown: true } : current));
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [needsShow]);

  // Exit fallback, for an exit whose end event never arrives. Reopening ends
  // `awaitingExit`, which clears the timer; the updater ignores a late fire.
  const awaitingExit = !present && state.mounted && exitMs > 0;
  useEffect(() => {
    if (!awaitingExit) return;
    const timer = setTimeout(() => {
      setState((current) => (current.present ? current : { ...current, mounted: false }));
    }, exitMs + EXIT_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [awaitingExit, exitMs]);

  const onTransitionEnd = useCallback(() => {
    setState((current) =>
      current.present || !current.mounted ? current : { ...current, mounted: false },
    );
  }, []);

  return {
    mounted: state.mounted,
    shown: state.shown,
    onTransitionEnd,
  };
}
