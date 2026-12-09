import { useCallback, useEffect, useRef, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import type { NativeAnimatedStyle } from "../lib/MotionView";
import type { Collapse, CollapseOptions } from "./useCollapse";

export type { Collapse, CollapseOptions } from "./useCollapse";

/**
 * The curve CSS calls `ease-in-out`, so native and web move alike. Built on
 * first use, not at import: importing the hooks entry must not call into
 * Reanimated (an app's test may stub it, or set it up later).
 */
let easeInOut: ReturnType<typeof Easing.bezier> | undefined;
function getEaseInOut(): ReturnType<typeof Easing.bezier> {
  if (easeInOut === undefined) easeInOut = Easing.bezier(0.42, 0, 0.58, 1);
  return easeInOut;
}

const CLIP = { overflow: "hidden" } as const;
const OUT_OF_FLOW = { position: "absolute", top: 0, left: 0, right: 0 } as const;

interface CollapseState {
  /** The `open` and `ms` this state was last adjusted for. */
  open: boolean;
  ms: number;
  mounted: boolean;
  /** True only while an initially-open item is still in normal flow awaiting UI-thread height sync. */
  inFlow: boolean;
}

/**
 * Native half of `useCollapse`. The web file stages a CSS transition from JS;
 * on phones that staging raced the UI thread (late starts, a 31-47 px bulge on
 * every swap on a Pixel 6a). Here the height is `measured × progress`, both
 * shared values, computed on the UI thread every frame:
 *
 * - `progress` starts moving in the effect that sees `open` change, so an item
 *   closing and an item opening in one commit start on the same frame.
 * - Nothing is staged. A first-time open has no measurement for a frame or
 *   two; the height is 0 until the layout event arrives, then joins the curve.
 * - Content that reflows while open (including a child such as an Android
 *   Compose field that measures a frame after mount, or a validation error
 *   line appearing later) resizes the clip at once without re-running `withTiming`.
 * - An item open on its first render is in flow until measured, so nothing
 *   animates at mount. It turns absolute two frames after the UI thread has
 *   its height (in flow, Yoga caps a text child at its parent's height when
 *   the clip shrinks), or immediately if a close begins before those two
 *   frames elapse.
 *
 * This is the one kit file with worklets, marked with explicit `"worklet"`
 * directives. They run because the app's Babel worklets plugin (added by
 * babel-preset-expo) transforms the kit's built file inside `node_modules`.
 * Shared values are written with `.set()` / `.get()`, which React Compiler
 * leaves alone.
 */
export function useCollapse(open: boolean, ms: number, options: CollapseOptions = {}): Collapse {
  const keepMounted = options.keepMounted ?? false;
  const [startsOpen] = useState(open);
  const [state, setState] = useState<CollapseState>({ open, ms, mounted: open, inFlow: open });
  const outOfFlowRafRef = useRef<{ first: number | null; second: number | null }>({
    first: null,
    second: null,
  });
  const progress = useSharedValue(open ? 1 : 0);
  const contentHeight = useSharedValue(-1);

  // `open` or `ms` changed: an open mounts now; a close with no duration
  // unmounts now; a timed close stays mounted until its animation finishes
  // and immediately takes content out of flow so the shrinking clip cannot
  // squash its children.
  if (state.open !== open || state.ms !== ms) {
    setState({
      open,
      ms,
      mounted: open || (ms > 0 && state.mounted),
      inFlow: open ? state.inFlow : false,
    });
  }

  const cancelOutOfFlowRaf = useCallback(() => {
    const raf = outOfFlowRafRef.current;
    if (raf.first !== null) {
      cancelAnimationFrame(raf.first);
      raf.first = null;
    }
    if (raf.second !== null) {
      cancelAnimationFrame(raf.second);
      raf.second = null;
    }
  }, []);

  useEffect(() => {
    if (!state.inFlow) cancelOutOfFlowRaf();
  }, [state.inFlow, cancelOutOfFlowRaf]);

  useEffect(() => cancelOutOfFlowRaf, [cancelOutOfFlowRaf]);

  // A finished close unmounts, unless the item was reopened since: the
  // updater reads the latest `open`, so a late callback cannot unmount it.
  const finishClose = useCallback(() => {
    setState((current) => (current.open ? current : { ...current, mounted: false }));
  }, []);

  useEffect(() => {
    if (ms <= 0) {
      progress.set(open ? 1 : 0);
      return;
    }
    progress.set(
      withTiming(open ? 1 : 0, { duration: ms, easing: getEaseInOut() }, (finished) => {
        "worklet";
        if (finished && !open) runOnJS(finishClose)();
      }),
    );
  }, [open, ms, progress, finishClose]);

  const animatedStyle = useAnimatedStyle(() => {
    "worklet";
    const height = contentHeight.get();
    if (height < 0) {
      return startsOpen && progress.get() === 1 ? {} : { height: 0 };
    }
    return { height: height * progress.get() };
  });

  const onContentLayout = useCallback(
    (event: LayoutChangeEvent) => {
      // If a close started while still in flow, ignore measurements from the
      // shrinking parent clip. While open, keep accepting layout updates (such
      // as an Android Compose field reporting its height a frame after mount).
      if (state.inFlow && !open) return;
      contentHeight.set(event.nativeEvent.layout.height);
      if (
        state.inFlow &&
        outOfFlowRafRef.current.first === null &&
        outOfFlowRafRef.current.second === null
      ) {
        outOfFlowRafRef.current.first = requestAnimationFrame(() => {
          outOfFlowRafRef.current.first = null;
          outOfFlowRafRef.current.second = requestAnimationFrame(() => {
            outOfFlowRafRef.current.second = null;
            setState((current) => (current.inFlow ? { ...current, inFlow: false } : current));
          });
        });
      }
    },
    [state.inFlow, open, contentHeight],
  );

  return {
    mounted: keepMounted || state.mounted,
    // Reanimated's handle is opaque to shared code (`NativeAnimatedStyle`);
    // `MotionView.native` hands it to `Animated.View` untouched.
    clipStyle: [CLIP, animatedStyle as unknown as NativeAnimatedStyle],
    contentStyle: state.inFlow ? null : OUT_OF_FLOW,
    onContentLayout,
    // Nothing to wait for: `progress` finishing is the end signal here.
    onClipTransitionEnd: noop,
  };
}

function noop() {}
