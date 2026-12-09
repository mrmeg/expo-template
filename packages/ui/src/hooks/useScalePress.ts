import { useCallback, useMemo } from "react";
import { Animated } from "react-native";
import { interaction } from "../constants/interaction";
import { hapticLight, hapticPress } from "../lib/haptics";
import { useAnimatedValue } from "../lib/useAnimatedValue";
import { shouldUseNativeDriver } from "../lib/animations";
import { useReducedMotion } from "./useReduceMotion";

interface ScalePressOptions {
  /**
   * Scale value when pressed (1 = no change, 0.97 = subtle, 0.93 = more pronounced)
   * @default 0.97
   */
  scaleTo?: number;
  /**
   * Haptic on press-in. `"setting"` follows the provider-level `haptics`
   * setting (a light tap only under `"all"`); `true` always taps; `false`
   * never does.
   * @default "setting"
   */
  haptic?: boolean | "setting";
  /**
   * Spring damping for bounce-back
   * @default 20
   */
  damping?: number;
  /**
   * Spring stiffness
   * @default 300
   */
  stiffness?: number;
  /**
   * Whether the component is disabled (skips animation)
   * @default false
   */
  disabled?: boolean;
  /**
   * Under Reduce Motion the scale stays at 1; with this on, the returned
   * `animatedStyle` dims to `interaction.pressedOpacity` while pressed
   * instead, so the press still shows. Turn it on for controls that draw no
   * pressed state of their own; leave it off where the pressable already
   * dims (Button, Card, Item), or the press would dim twice.
   * @default false
   */
  reducedMotionOpacity?: boolean;
}

/**
 * Hook for press-feedback scale animation using React Native Animated.
 *
 * Returns an animated style and onPressIn/onPressOut handlers to spread onto a
 * Pressable. Under reduced motion the scale stays at 1, and the press shows
 * as opacity instead: the component's own pressed opacity, or the hook's
 * (`reducedMotionOpacity`) for controls that have none.
 *
 * @example
 * ```tsx
 * const { animatedStyle, pressHandlers } = useScalePress();
 *
 * <Animated.View style={animatedStyle}>
 *   <Pressable {...pressHandlers} onPress={handlePress}>
 *     <Text>Press me</Text>
 *   </Pressable>
 * </Animated.View>
 * ```
 */
export function useScalePress(options: ScalePressOptions = {}) {
  const {
    scaleTo = 0.97,
    haptic = "setting",
    damping = 20,
    stiffness = 300,
    disabled = false,
    reducedMotionOpacity = false,
  } = options;

  const reduceMotion = useReducedMotion();
  const scale = useAnimatedValue(1);
  const opacity = useAnimatedValue(1);

  const animateTo = useCallback(
    (toValue: number, pressed: boolean) => {
      scale.stopAnimation();

      // Reduced motion: no scale change at all (not even an instant jump), so
      // the surface stays still while a pressed opacity does the signalling:
      // the component's own, or this hook's under `reducedMotionOpacity`.
      if (reduceMotion) {
        scale.setValue(1);
        opacity.setValue(pressed ? interaction.pressedOpacity : 1);
        return;
      }
      opacity.setValue(1);

      Animated.spring(scale, {
        toValue,
        damping,
        stiffness,
        useNativeDriver: shouldUseNativeDriver,
      }).start();
    },
    [damping, opacity, reduceMotion, scale, stiffness],
  );

  const onPressIn = useCallback(() => {
    if (disabled) return;
    if (haptic === true) hapticLight();
    else if (haptic === "setting") hapticPress();
    animateTo(scaleTo, true);
  }, [animateTo, disabled, haptic, scaleTo]);

  // Always settles back, even if the control turned disabled mid-press (a
  // toggle that starts loading on press), so it is never left scaled or dimmed.
  const onPressOut = useCallback(() => {
    animateTo(1, false);
  }, [animateTo]);

  const animatedStyle = useMemo(
    () => (reducedMotionOpacity ? { opacity, transform: [{ scale }] } : { transform: [{ scale }] }),
    [opacity, reducedMotionOpacity, scale],
  );

  return {
    animatedStyle,
    pressHandlers: { onPressIn, onPressOut },
    scale,
  };
}
