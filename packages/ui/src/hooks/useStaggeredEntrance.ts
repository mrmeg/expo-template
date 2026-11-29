import { useEffect, useMemo, useState } from "react";
import { Animated, Easing } from "react-native";
import { useHydrated } from "./useHydrated";
import { useReducedMotion } from "./useReduceMotion";
import { durations } from "../constants/motion";
import { useAnimatedValue } from "../lib/useAnimatedValue";
import { shouldUseNativeDriver } from "../lib/animations";

type EntranceType = "fade" | "fadeSlideUp" | "fadeSlideDown" | "scale";

interface StaggeredEntranceOptions {
  /**
   * Type of entrance animation
   * @default "fadeSlideUp"
   */
  type?: EntranceType;
  /**
   * Delay before this item starts animating (ms).
   * Use index * staggerMs for staggered lists.
   * @default 0
   */
  delay?: number;
  /**
   * Duration of the entrance animation (ms)
   * @default durations.normal (200)
   */
  duration?: number;
  /**
   * Slide distance in pixels (for fadeSlideUp/fadeSlideDown)
   * @default 8
   */
  slideDistance?: number;
  /**
   * Initial scale (for scale type)
   * @default 0.95
   */
  initialScale?: number;
}

/**
 * Hook for entrance animations with stagger support using React Native Animated.
 *
 * Returns an animated style to apply to an Animated.View.
 * Respects reduced motion preferences.
 *
 * A view first rendered on the server or in the hydration pass starts and
 * stays at its final state, so server markup is never shipped hidden and
 * nothing animates while the page hydrates. Views that mount after
 * hydration, and every native view, animate in.
 *
 * @example
 * ```tsx
 * // Single entrance
 * const entranceStyle = useStaggeredEntrance({ type: "fadeSlideUp" });
 * <Animated.View style={entranceStyle}>...</Animated.View>
 *
 * // Staggered list
 * {items.map((item, i) => {
 *   const style = useStaggeredEntrance({ delay: i * 50 });
 *   return <Animated.View key={item.id} style={style}>...</Animated.View>;
 * })}
 * ```
 */
export function useStaggeredEntrance(options: StaggeredEntranceOptions = {}) {
  const {
    type = "fadeSlideUp",
    delay = 0,
    duration = durations.normal,
    slideDistance = 8,
    initialScale = 0.95,
  } = options;

  const reduceMotion = useReducedMotion();
  // Whether the tree was live when this view first rendered, read once: false
  // on the server and through the hydration pass, true for a view mounted
  // after hydration and always true on native, which never hydrates. A view
  // that was in the server markup keeps `false` after hydration finishes.
  const hydrated = useHydrated();
  const [mountedLive] = useState(hydrated);
  const settled = reduceMotion || !mountedLive;

  const opacity = useAnimatedValue(settled ? 1 : 0);
  const translateY = useAnimatedValue(
    settled
      ? 0
      : type === "fadeSlideUp"
        ? slideDistance
        : type === "fadeSlideDown"
          ? -slideDistance
          : 0
  );
  const scale = useAnimatedValue(
    settled ? 1 : type === "scale" ? initialScale : 1
  );

  useEffect(() => {
    if (settled) {
      opacity.setValue(1);
      translateY.setValue(0);
      scale.setValue(1);
      return;
    }

    opacity.setValue(0);
    translateY.setValue(
      type === "fadeSlideUp"
        ? slideDistance
        : type === "fadeSlideDown"
          ? -slideDistance
          : 0
    );
    scale.setValue(type === "scale" ? initialScale : 1);

    const timingConfig = {
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: shouldUseNativeDriver,
    };

    const animations = [
      Animated.timing(opacity, {
        toValue: 1,
        ...timingConfig,
      }),
    ];

    if (type === "fadeSlideUp" || type === "fadeSlideDown") {
      animations.push(
        Animated.timing(translateY, {
          toValue: 0,
          ...timingConfig,
        })
      );
    }

    if (type === "scale") {
      animations.push(
        Animated.spring(scale, {
          toValue: 1,
          damping: 14,
          stiffness: 250,
          useNativeDriver: shouldUseNativeDriver,
        })
      );
    }

    const animation = delay > 0
      ? Animated.sequence([Animated.delay(delay), Animated.parallel(animations)])
      : Animated.parallel(animations);

    animation.start();
    return () => animation.stop();
  }, [delay, duration, initialScale, opacity, scale, settled, slideDistance, translateY, type]);

  const animatedStyle = useMemo(() => {
    if (type === "fade") {
      return { opacity };
    }
    if (type === "fadeSlideUp" || type === "fadeSlideDown") {
      return {
        opacity,
        transform: [{ translateY }],
      };
    }
    // scale
    return {
      opacity,
      transform: [{ scale }],
    };
  }, [opacity, scale, translateY, type]);

  return animatedStyle;
}

/**
 * Convenience constant: default stagger delay between items (ms)
 */
export const STAGGER_DELAY = 30;
