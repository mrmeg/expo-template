import type { ComponentType } from "react";
import Animated from "react-native-reanimated";
import type { MotionViewProps } from "./MotionView";

export type { MotionStyle, MotionViewProps, NativeAnimatedStyle } from "./MotionView";

type ReanimatedViewProps = Omit<MotionViewProps, "onTransitionEnd"> & {
  onCSSTransitionEnd?: () => void;
};

// `MotionStyle` is a subset of what Reanimated's CSS transitions accept, and a
// `NativeAnimatedStyle` is Reanimated's own handle, so the props pass through
// as they are; the cast only narrows Reanimated's wider prop types to these.
const AnimatedView = Animated.View as unknown as ComponentType<ReanimatedViewProps>;

/**
 * Native half of `MotionView`: Reanimated's `Animated.View` reads the same
 * `transition*` style props as CSS transitions and runs them on the UI
 * thread, so a JS-thread stall never holds a transition. `onTransitionEnd` is
 * Reanimated's `onCSSTransitionEnd` (4.6 and later; earlier versions ignore
 * it, and callers keep a fallback timer).
 *
 * Nothing here is a worklet. The one kit file that is, `hooks/useCollapse.native`,
 * relies on the app's Babel worklets plugin transforming the kit inside
 * `node_modules`, as babel-preset-expo does.
 */
export function MotionView({ onTransitionEnd, ...props }: MotionViewProps) {
  return <AnimatedView onCSSTransitionEnd={onTransitionEnd} {...props} />;
}
