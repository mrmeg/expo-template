import { useCallback, useEffect, useState } from "react";
import type { LayoutChangeEvent, ViewStyle } from "react-native";
import type { MotionStyle, NativeAnimatedStyle } from "../lib/MotionView";

/**
 * How long past the duration to wait before settling anyway. The clip's
 * transition-end event is the real signal (a timer started at render time
 * unmounted the content with 4-8 px of height still showing on web); this only
 * covers a transition that never reports.
 */
const SETTLE_FALLBACK_MS = 400;
/** How long to wait for the first layout event before opening regardless. */
const MEASURE_FALLBACK_MS = 100;

/**
 * - `closed`: nothing rendered (or, kept mounted, clipped to height 0).
 * - `measuring`: mounted at height 0 until the content reports its layout.
 * - `opening`: height is the measured value; the transition runs.
 * - `open`: at rest. No height, transition duration 0.
 * - `waiting`: two frames at the measured height with nothing else changed
 *   but the duration, so a close starts in step with the open it is swapping
 *   with.
 * - `closing`: height 0; the transition runs.
 */
type Stage = "closed" | "measuring" | "opening" | "open" | "waiting" | "closing";

export interface CollapseOptions {
  /**
   * The caller keeps the content mounted while closed (a `forceMount` prop),
   * clipped to height 0, instead of unmounting it once a close has run.
   * `mounted` is then always `true`.
   */
  keepMounted?: boolean;
}

export interface Collapse {
  /** Render the content. `false` once a close has finished (unless `keepMounted`). */
  mounted: boolean;
  /**
   * Style for the outer clipping `MotionView`: a `MotionStyle` on web, and on
   * native the clip plus Reanimated's animated height (`NativeAnimatedStyle`).
   */
  clipStyle: MotionStyle | readonly [MotionStyle, NativeAnimatedStyle];
  /** Style for the inner content view, before the caller's own styles. */
  contentStyle: ViewStyle | null;
  /** `onLayout` for the inner content view. */
  onContentLayout: (event: LayoutChangeEvent) => void;
  /** `onTransitionEnd` for the outer clipping `MotionView`. */
  onClipTransitionEnd: () => void;
}

/**
 * Everything the stages depend on, in one state: the request a stage was
 * computed for can never be out of step with it (see `useCollapse`).
 */
interface CollapseState {
  /** The `open` and `ms` the stage was last adjusted for. */
  open: boolean;
  ms: number;
  stage: Stage;
  /** The content's last layout height. */
  measured: number | null;
}

/**
 * A move a late event (a frame, a timer, a layout or transition end) asks
 * for: taken only if the stage is still `from` and the request still wants
 * the direction it leads, so nothing late can move a stage the request no
 * longer wants.
 */
function settle(current: CollapseState, from: Stage, to: Stage): CollapseState {
  const opens = from === "measuring" || from === "opening";
  return current.stage === from && current.open === opens ? { ...current, stage: to } : current;
}

/** The stage a change of `open` or `ms` moves to, from the current one. */
function nextStage(from: Stage, open: boolean, ms: number, keptOnScreen: boolean): Stage {
  if (ms <= 0) return open ? "open" : "closed";
  if (open) {
    if (from === "closed") return keptOnScreen ? "opening" : "measuring";
    return from === "open" ? "open" : "opening";
  }
  if (from === "open") return "waiting";
  if (from === "measuring") return "closed";
  if (from === "opening") return "closing";
  return from;
}

/**
 * Height transition for collapsible content: web, and the type every platform
 * shares. Native is `useCollapse.native.ts`, which drives the height from
 * Reanimated shared values instead (staging a transition from JS raced the UI
 * thread on phones). What three rounds on devices settled:
 *
 * - The content stays in normal flow in every stage and is measured there.
 *   A react-native-web `View` is a `flex-shrink: 0` flex item, so inside a
 *   0-tall `overflow: hidden` clip it keeps its natural height (which
 *   `offsetHeight` reports) and its width still sizes a shrink-wrapped
 *   parent. Absolutely positioned, it dropped out of that width: in a
 *   shrink-wrapped accordion its text wrapped to a second line while it
 *   moved, then the clip dropped a line's height when it came to rest.
 *   Only native positions the content absolutely (`useCollapse.native.ts`):
 *   in flow, Yoga caps a child's measured height at its parent's, so the
 *   content of a 0-tall clip measured as its padding only.
 * - `transitionProperty` is declared for the clip's whole life. Reanimated
 *   ignores a transition whose property is first declared in the same update
 *   as the value change (a browser honours it), and on Android adding it
 *   together with a first numeric height flashed the closed layout. Between
 *   rest and motion only the duration changes alongside the height, which
 *   both engines honour in the same update as the value.
 * - At rest the clip has no height, so content that reflows (a web font
 *   arriving, a window resize) resizes the clip in the same frame. Entering
 *   rest runs no transition (duration 0), and leaving it neither: `auto` is
 *   no start value to transition from.
 * - Stages advance on platform events (the content's layout, the clip's
 *   transition end), with timers only as fallbacks. A timer started at render
 *   time races the UI thread: exits were cut short on Android and web.
 * - An item that is open on the first render is at rest, so server markup is
 *   whole, and neither hydration nor its first measurement changes the clip
 *   or animates anything.
 *
 * A change of `open` or `ms` moves the stage while rendering, so the first
 * commit after it already carries the new stage. Late events go through
 * `settle`, an updater that reads the current stage and request, never ones
 * a closure captured.
 *
 * The request and the stage are one state, not two. React applies an update
 * made while rendering only to the rendered state, not the base it replays
 * from, when that hook also holds a skipped lower-priority update; a later
 * render of that priority then recomputes the hook from the base and the
 * render-phase update is gone. Held in two hooks, a click's adjust (sync
 * priority) lost the stage but kept the request while a layout event's
 * updater (default priority, from react-native-web's measuring timer) was
 * pending: the closing item went back to `open` with `open` false, and since
 * the request already matched, nothing moved it again. In one state the
 * request is lost with the stage, so the next render adjusts again.
 */
export function useCollapse(open: boolean, ms: number, options: CollapseOptions = {}): Collapse {
  const keepMounted = options.keepMounted ?? false;
  const [state, setState] = useState<CollapseState>(() => ({
    open,
    ms,
    stage: open ? "open" : "closed",
    measured: null,
  }));

  // What the caller asked for. Kept-mounted content that was measured while
  // closed has had its 0-tall clip on screen all along, so it skips measuring.
  if (state.open !== open || state.ms !== ms) {
    setState({
      ...state,
      open,
      ms,
      stage: nextStage(state.stage, open, ms, keepMounted && state.measured != null),
    });
  }
  const { stage, measured } = state;

  // What each stage waits for when no event moves it on.
  useEffect(() => {
    if (stage === "waiting") {
      let second = 0;
      const first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => {
          setState((current) => settle(current, "waiting", "closing"));
        });
      });
      return () => {
        cancelAnimationFrame(first);
        cancelAnimationFrame(second);
      };
    }
    const fallback =
      stage === "measuring"
        ? ([MEASURE_FALLBACK_MS, "opening"] as const)
        : stage === "opening"
          ? ([ms + SETTLE_FALLBACK_MS, "open"] as const)
          : stage === "closing"
            ? ([ms + SETTLE_FALLBACK_MS, "closed"] as const)
            : null;
    if (!fallback) return;
    const [delay, to] = fallback;
    const timer = setTimeout(() => setState((current) => settle(current, stage, to)), delay);
    return () => clearTimeout(timer);
  }, [stage, ms]);

  const onContentLayout = useCallback((event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height;
    // The layout event proves the platform has the 0-tall clip on screen,
    // which counting frames cannot: under load two renders reached native
    // as one update and the open snapped.
    setState((current) => {
      const next = settle(current, "measuring", "opening");
      return next.measured === height ? next : { ...next, measured: height };
    });
  }, []);

  const onClipTransitionEnd = useCallback(() => {
    setState((current) =>
      current.stage === "opening"
        ? settle(current, "opening", "open")
        : settle(current, "closing", "closed"),
    );
  }, []);

  // At rest open, the clip has no height, so the browser sizes it: the
  // measurement is `offsetHeight`, whole pixels, and pinning it clipped or
  // padded fractional content by up to half a pixel, and changed the clip of
  // server-rendered content after hydration. Only motion uses the measured
  // number: `waiting` holds it (an `auto` start does not transition) so
  // `closing` has a height to leave.
  const height =
    stage === "closed" || stage === "measuring" || stage === "closing"
      ? 0
      : stage === "opening"
        ? (measured ?? 0)
        : stage === "waiting"
          ? (measured ?? undefined)
          : undefined;

  return {
    mounted: keepMounted || stage !== "closed",
    clipStyle: {
      overflow: "hidden",
      height,
      transitionProperty: "height",
      transitionDuration: stage === "open" || stage === "closed" ? "0ms" : `${ms}ms`,
      // One curve both ways: when one item closes as another opens, two
      // different curves make the rows below bulge mid-swap.
      transitionTimingFunction: "ease-in-out",
    },
    // In flow in every stage on web; see the header.
    contentStyle: null,
    onContentLayout,
    onClipTransitionEnd,
  };
}
