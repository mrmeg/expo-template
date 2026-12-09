import React from "react";
import { Animated, ViewProps } from "react-native";
import { useStaggeredEntrance } from "../hooks/useStaggeredEntrance";

/**
 * Animation type options
 */
export type AnimationType = "fade" | "fadeSlideUp" | "fadeSlideDown" | "scale";

interface AnimatedViewProps extends ViewProps {
  children: React.ReactNode;
  /**
   * Type of animation to use
   * @default "fade"
   */
  type?: AnimationType;
  /**
   * Animation duration in milliseconds for enter animation
   * @default 200
   */
  enterDuration?: number;
  /**
   * Delay before starting the enter animation (in milliseconds).
   * Orders the pieces of one reveal; do not stagger list rows with it.
   * @default 0
   */
  delay?: number;
}

/**
 * Cross-Platform Animated View Component
 * Uses React Native Animated for lightweight cross-platform animations
 *
 * Screens are static by default. Use this for the one moment per screen that
 * earns an entrance (a result arriving, a first-run reveal), not for every
 * section and never per row.
 *
 * Features:
 * - Multiple animation types (fade, fadeSlideUp, fadeSlideDown, scale)
 * - Configurable enter duration
 * - Optional delay to order the pieces of one reveal
 * - Respects reduced motion accessibility preference
 *
 * Usage:
 * ```tsx
 * // Simple fade
 * <AnimatedView>
 *   {children}
 * </AnimatedView>
 *
 * // Fade with slide up
 * <AnimatedView type="fadeSlideUp">
 *   {children}
 * </AnimatedView>
 * ```
 */
export function AnimatedView({
  children,
  type = "fade",
  enterDuration = 200,
  delay = 0,
  style,
  pointerEvents,
  ...props
}: AnimatedViewProps) {
  const entranceStyle = useStaggeredEntrance({
    type,
    delay,
    duration: enterDuration,
  });

  // The `pointerEvents` prop is deprecated on web (react-native-web warns and
  // lazily loads its warning module mid-render, which overflowed the first SSR
  // render of deep routes); keep accepting it for consumers, but as a style.
  return (
    <Animated.View style={[style, pointerEvents ? { pointerEvents } : null, entranceStyle]} {...props}>
      {children}
    </Animated.View>
  );
}
