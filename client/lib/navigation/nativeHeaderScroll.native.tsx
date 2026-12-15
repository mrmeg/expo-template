import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  type ReactNode,
} from "react";
import {
  Platform,
  SectionList,
  type FlatListProps,
  type ScrollViewProps,
  type SectionListProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  makeMutable,
  runOnJS,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import * as ExpoRouter from "expo-router";
import { useWindowInsets } from "@mrmeg/expo-ui/hooks";
import {
  clampScrollY,
  createInitialNativeHeaderMotion,
  glowOverscrollTranslateY,
  revealNativeHeaderMotion,
  settleNativeHeaderMotion,
  stepNativeHeaderMotion,
  type NativeHeaderMotionState,
  type NativeHeaderPhase,
} from "@/client/logic/navigation/topBarAutoHide";
import type {
  NativeHeaderDiscreteState,
  NativeHeaderRouteMotion,
  NativeHeaderScrollContextValue,
} from "./nativeHeaderScrollTypes";

export type {
  MutableNumberLike,
  NativeHeaderDiscreteState,
  NativeHeaderRouteMotion,
  NativeHeaderScrollContextValue,
} from "./nativeHeaderScrollTypes";

const SLIDE_DURATION_MS = 220;
const BACKDROP_FADE_OUT_MS = 160;
const SLIDE_EASING = Easing.bezier(0.2, 0, 0, 1);

// Created once at module scope so Reanimated preserves component identity across renders.
const AnimatedSectionList = Animated.createAnimatedComponent(SectionList) as unknown as React.ComponentType<
  SectionListProps<unknown, Record<string, unknown>>
>;

export const NativeHeaderScrollContext = createContext<NativeHeaderScrollContextValue>({
  motion: null,
  isTabRoute: false,
});

export const ScrollingBackdropContext = createContext(false);

export function NativeHeaderScrollProvider({
  motion,
  isTabRoute = false,
  children,
}: {
  motion: NativeHeaderRouteMotion | null;
  isTabRoute?: boolean;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ motion, isTabRoute }), [motion, isTabRoute]);
  return (
    <NativeHeaderScrollContext.Provider value={value}>
      {children}
    </NativeHeaderScrollContext.Provider>
  );
}

export function useNativeHeaderScrollContext(): NativeHeaderScrollContextValue {
  return useContext(NativeHeaderScrollContext);
}

export function useIsInsideScrollingBackdrop(): boolean {
  return useContext(ScrollingBackdropContext);
}

function applyMotionSharedValues(
  phaseSV: SharedValue<NativeHeaderPhase>,
  anchorYSV: SharedValue<number>,
  scrollYSV: SharedValue<number>,
  clampedYSV: SharedValue<number>,
  hiddenSV: SharedValue<boolean>,
  targetTranslateYSV: SharedValue<number>,
  targetBackdropSV: SharedValue<number>,
  translateYSV: SharedValue<number>,
  backdropOpacitySV: SharedValue<number>,
  prevHidden: boolean,
  prevElevated: boolean,
  next: NativeHeaderMotionState,
  notifyDiscrete: ((hidden: boolean, elevated: boolean, phase: NativeHeaderPhase, lastY: number) => void) | null,
) {
  "worklet";
  phaseSV.set(next.phase);
  anchorYSV.set(next.anchorY);
  scrollYSV.set(next.scrollY);
  clampedYSV.set(next.clampedY);
  hiddenSV.set(next.hidden);

  const prevTargetY = targetTranslateYSV.get();
  targetTranslateYSV.set(next.targetTranslateY);
  if (!next.animateTranslateY) {
    // Only snap when the target actually changed (or pinned), so a revealed -> top
    // transition at y <= 1 never cuts short an in-progress slide-in to 0.
    if (next.targetTranslateY !== prevTargetY || next.phase === "pinned") {
      translateYSV.set(next.targetTranslateY);
    }
  } else if (next.targetTranslateY !== prevTargetY) {
    translateYSV.set(
      withTiming(next.targetTranslateY, {
        duration: SLIDE_DURATION_MS,
        easing: SLIDE_EASING,
      }),
    );
  }

  const prevTargetBackdrop = targetBackdropSV.get();
  targetBackdropSV.set(next.targetBackdropOpacity);
  if (!next.animateBackdrop) {
    // Turning the backdrop ON (reveal, hidden pre-arm, pinned, Reduce Motion)
    // is always immediate so the first visible frame has full backdrop strength (F3).
    if (next.targetBackdropOpacity === 1 || next.targetBackdropOpacity !== prevTargetBackdrop) {
      backdropOpacitySV.set(next.targetBackdropOpacity);
    }
  } else if (next.targetBackdropOpacity !== prevTargetBackdrop) {
    backdropOpacitySV.set(
      withTiming(next.targetBackdropOpacity, {
        duration: BACKDROP_FADE_OUT_MS,
        easing: SLIDE_EASING,
      }),
    );
  }

  const nextElevated = next.targetBackdropOpacity > 0;
  if (notifyDiscrete && (prevHidden !== next.hidden || prevElevated !== nextElevated)) {
    runOnJS(notifyDiscrete)(next.hidden, nextElevated, next.phase, next.anchorY);
  }
}

/**
 * Create the per-route UI-thread shared values and discrete listener bundle
 * backing a native stack screen's auto-hiding header and overscroll-pinned glow.
 */
export function createNativeHeaderRouteMotion(
  initialPinnedBackdrop = false,
  initialBarHeight = Platform.OS === "ios" ? 44 : 56,
  initialTopInset = 0,
): NativeHeaderRouteMotion {
  const init = createInitialNativeHeaderMotion(initialPinnedBackdrop);
  const phase = makeMutable<NativeHeaderPhase>(init.phase);
  const anchorY = makeMutable(init.anchorY);
  const scrollY = makeMutable(init.scrollY);
  const clampedY = makeMutable(init.clampedY);
  const hidden = makeMutable(init.hidden);
  const targetTranslateY = makeMutable(init.targetTranslateY);
  const targetBackdropOpacity = makeMutable(init.targetBackdropOpacity);
  const translateY = makeMutable(init.targetTranslateY);
  const backdropOpacity = makeMutable(init.targetBackdropOpacity);
  const pinnedBackdrop = makeMutable(initialPinnedBackdrop);
  const barHeight = makeMutable(initialBarHeight);
  const topInset = makeMutable(initialTopInset);
  const reducedMotion = makeMutable(false);
  const focusedScrollers = makeMutable<readonly string[] | null>(null);

  const listeners = new Set<(state: NativeHeaderDiscreteState) => void>();
  const focusedOffsetGetters: Array<() => number> = [];
  const focusedScrollerIds = new Set<string>();

  let discrete: NativeHeaderDiscreteState = {
    hidden: init.hidden,
    pinnedBackdrop: initialPinnedBackdrop,
    elevated: init.targetBackdropOpacity > 0,
    phase: init.phase,
    lastY: init.anchorY,
  };

  const emitIfChanged = (next: NativeHeaderDiscreteState) => {
    const prev = discrete;
    discrete = next;
    if (
      prev.hidden !== next.hidden ||
      prev.elevated !== next.elevated ||
      prev.pinnedBackdrop !== next.pinnedBackdrop
    ) {
      for (const listener of listeners) {
        listener(next);
      }
    }
  };

  const notifyDiscreteFromUI = (
    nextHidden: boolean,
    nextElevated: boolean,
    nextPhase: NativeHeaderPhase,
    nextLastY: number,
  ) => {
    emitIfChanged({
      hidden: nextHidden,
      pinnedBackdrop: pinnedBackdrop.value,
      elevated: nextElevated,
      phase: nextPhase,
      lastY: nextLastY,
    });
  };

  const applyFromJS = (next: NativeHeaderMotionState) => {
    const prevHidden = hidden.value;
    const prevElevated = targetBackdropOpacity.value > 0;
    phase.value = next.phase;
    anchorY.value = next.anchorY;
    scrollY.value = next.scrollY;
    clampedY.value = next.clampedY;
    hidden.value = next.hidden;

    const prevTargetY = targetTranslateY.value;
    targetTranslateY.value = next.targetTranslateY;
    if (!next.animateTranslateY) {
      if (next.targetTranslateY !== prevTargetY || next.phase === "pinned") {
        translateY.value = next.targetTranslateY;
      }
    } else if (next.targetTranslateY !== prevTargetY) {
      translateY.value = withTiming(next.targetTranslateY, {
        duration: SLIDE_DURATION_MS,
        easing: SLIDE_EASING,
      });
    }

    const prevTargetBackdrop = targetBackdropOpacity.value;
    targetBackdropOpacity.value = next.targetBackdropOpacity;
    if (!next.animateBackdrop) {
      if (next.targetBackdropOpacity === 1 || next.targetBackdropOpacity !== prevTargetBackdrop) {
        backdropOpacity.value = next.targetBackdropOpacity;
      }
    } else if (next.targetBackdropOpacity !== prevTargetBackdrop) {
      backdropOpacity.value = withTiming(next.targetBackdropOpacity, {
        duration: BACKDROP_FADE_OUT_MS,
        easing: SLIDE_EASING,
      });
    }

    const nextElevated = next.targetBackdropOpacity > 0;
    if (prevHidden !== next.hidden || prevElevated !== nextElevated) {
      notifyDiscreteFromUI(next.hidden, nextElevated, next.phase, next.anchorY);
    }
  };

  const readCurrentMotion = (): NativeHeaderMotionState => ({
    phase: phase.value,
    anchorY: anchorY.value,
    scrollY: scrollY.value,
    clampedY: clampedY.value,
    hidden: hidden.value,
    targetTranslateY: targetTranslateY.value,
    animateTranslateY: false,
    targetBackdropOpacity: targetBackdropOpacity.value,
    animateBackdrop: false,
  });

  return {
    phase,
    anchorY,
    scrollY,
    clampedY,
    hidden,
    targetTranslateY,
    targetBackdropOpacity,
    translateY,
    backdropOpacity,
    pinnedBackdrop,
    barHeight,
    topInset,
    reducedMotion,
    focusedScrollers,
    getDiscreteState: () => discrete,
    subscribeDiscrete(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notifyDiscreteFromUI,
    syncLayoutMetrics(nextBarHeight, nextTopInset, nextReducedMotion) {
      barHeight.value = nextBarHeight;
      topInset.value = nextTopInset;
      reducedMotion.value = nextReducedMotion;
    },
    setPinnedBackdrop(pinned) {
      if (pinnedBackdrop.value === pinned) return;
      pinnedBackdrop.value = pinned;
      const next = revealNativeHeaderMotion(clampedY.value, Number.MAX_SAFE_INTEGER, {
        pinnedBackdrop: pinned,
      });
      phase.value = next.phase;
      anchorY.value = next.anchorY;
      scrollY.value = next.scrollY;
      clampedY.value = next.clampedY;
      hidden.value = next.hidden;
      targetTranslateY.value = next.targetTranslateY;
      translateY.value = next.targetTranslateY;
      targetBackdropOpacity.value = next.targetBackdropOpacity;
      backdropOpacity.value = next.targetBackdropOpacity;
      emitIfChanged({
        hidden: next.hidden,
        pinnedBackdrop: pinned,
        elevated: next.targetBackdropOpacity > 0,
        phase: next.phase,
        lastY: next.anchorY,
      });
    },
    registerFocusedOffsetGetter(getter, scrollerId) {
      focusedOffsetGetters.push(getter);
      if (scrollerId !== undefined) {
        focusedScrollerIds.add(scrollerId);
        focusedScrollers.value = [...focusedScrollerIds];
      }
      return () => {
        if (scrollerId !== undefined && focusedScrollerIds.delete(scrollerId)) {
          focusedScrollers.value = [...focusedScrollerIds];
        }
        const idx = focusedOffsetGetters.lastIndexOf(getter);
        if (idx >= 0) focusedOffsetGetters.splice(idx, 1);
      };
    },
    reveal(explicitScrollY, maxScrollY = Number.MAX_SAFE_INTEGER) {
      const activeGetter = focusedOffsetGetters[focusedOffsetGetters.length - 1];
      const y = explicitScrollY !== undefined ? explicitScrollY : (activeGetter ? activeGetter() : 0);
      const next = revealNativeHeaderMotion(y, maxScrollY, { pinnedBackdrop: pinnedBackdrop.value });
      phase.value = next.phase;
      anchorY.value = next.anchorY;
      scrollY.value = next.scrollY;
      clampedY.value = next.clampedY;
      hidden.value = next.hidden;
      targetTranslateY.value = next.targetTranslateY;
      translateY.value = next.targetTranslateY;
      targetBackdropOpacity.value = next.targetBackdropOpacity;
      backdropOpacity.value = next.targetBackdropOpacity;
      emitIfChanged({
        hidden: next.hidden,
        pinnedBackdrop: pinnedBackdrop.value,
        elevated: next.targetBackdropOpacity > 0,
        phase: next.phase,
        lastY: next.anchorY,
      });
    },
    reportScrollJS(metrics, options) {
      const next = stepNativeHeaderMotion(readCurrentMotion(), {
        rawScrollY: metrics.y,
        topContentInset: options?.topContentInset ?? 0,
        maxScrollY: metrics.maxY,
        barHeight: options?.barHeight ?? barHeight.value,
        topInset: topInset.value,
        pinnedBackdrop: pinnedBackdrop.value,
        reducedMotion: reducedMotion.value,
      });
      applyFromJS(next);
    },
    settleJS(maxScrollY) {
      const next = settleNativeHeaderMotion(readCurrentMotion(), {
        maxScrollY,
        barHeight: barHeight.value,
        pinnedBackdrop: pinnedBackdrop.value,
        reducedMotion: reducedMotion.value,
      });
      applyFromJS(next);
    },
  };
}

function useContentInsetValues(automaticInsets: boolean) {
  const insets = useWindowInsets();
  const useAuto = Platform.OS === "ios" && automaticInsets;
  const topInsetVal = useAuto ? insets.top : 0;
  // In a tab the window inset already counts the tab bar.
  const bottomInsetVal = useAuto ? insets.bottom : 0;

  const topContentInsetSV = useSharedValue(topInsetVal);
  const bottomContentInsetSV = useSharedValue(bottomInsetVal);

  useEffect(() => {
    topContentInsetSV.set(topInsetVal);
    bottomContentInsetSV.set(bottomInsetVal);
  }, [topInsetVal, bottomInsetVal, topContentInsetSV, bottomContentInsetSV]);

  return { topContentInsetSV, bottomContentInsetSV };
}

// Some unit tests partially mock `expo-router` without `useFocusEffect`.
// Bind once at module load so hook call order never branches per render.
const useFocusEffectSafe: typeof ExpoRouter.useFocusEffect =
  typeof ExpoRouter.useFocusEffect === "function"
    ? ExpoRouter.useFocusEffect
    : (effect) => {
      useEffect(() => effect(), [effect]);
    };

/**
 * While its screen is focused, lets this scroll view move the route's header
 * and gives `reveal()` its offset. The tabs share one header, and a tab left
 * scrolled keeps reporting: iOS clamps its offset when the keyboard hides and
 * shows the tab bar, and that late event used to hide the header of the tab on
 * screen. A screen may register several (the Media tab has its grid and its
 * empty state), whichever of them is mounted.
 */
function useFocusedScrollerRegistration(
  motion: NativeHeaderRouteMotion | null,
  scrollerId: string,
  localClampedY: SharedValue<number>,
) {
  useFocusEffectSafe(
    useCallback(() => {
      if (!motion) return;
      return motion.registerFocusedOffsetGetter(() => localClampedY.get(), scrollerId);
    }, [motion, scrollerId, localClampedY]),
  );
}

/**
 * Build a UI-thread Reanimated `useAnimatedScrollHandler` that feeds the
 * enclosing stack route's `NativeHeaderRouteMotion` directly without touching
 * the JS thread on every scroll pixel.
 */
export function useNativeHeaderScrollHandler(options?: { automaticInsets?: boolean }) {
  const { motion } = useNativeHeaderScrollContext();
  const automaticInsets = options?.automaticInsets ?? false;
  const { topContentInsetSV, bottomContentInsetSV } = useContentInsetValues(automaticInsets);
  const scrollerId = useId();
  const localClampedY = useSharedValue(0);
  const lastMaxScrollY = useSharedValue(0);

  // Fallback mutables keep hook call order unconditional when outside a stack layout.
  const fbPhase = useSharedValue<NativeHeaderPhase>("top");
  const fbNum = useSharedValue(0);
  const fbBool = useSharedValue(false);
  const fbFocused = useSharedValue<readonly string[] | null>(null);

  const hasMotion = motion !== null;
  const phaseSV = (motion?.phase ?? fbPhase) as SharedValue<NativeHeaderPhase>;
  const anchorYSV = (motion?.anchorY ?? fbNum) as SharedValue<number>;
  const scrollYSV = (motion?.scrollY ?? fbNum) as SharedValue<number>;
  const clampedYSV = (motion?.clampedY ?? fbNum) as SharedValue<number>;
  const hiddenSV = (motion?.hidden ?? fbBool) as SharedValue<boolean>;
  const targetTranslateYSV = (motion?.targetTranslateY ?? fbNum) as SharedValue<number>;
  const targetBackdropSV = (motion?.targetBackdropOpacity ?? fbNum) as SharedValue<number>;
  const translateYSV = (motion?.translateY ?? fbNum) as SharedValue<number>;
  const backdropOpacitySV = (motion?.backdropOpacity ?? fbNum) as SharedValue<number>;
  const pinnedBackdropSV = (motion?.pinnedBackdrop ?? fbBool) as SharedValue<boolean>;
  const barHeightSV = (motion?.barHeight ?? fbNum) as SharedValue<number>;
  const topInsetSV = (motion?.topInset ?? fbNum) as SharedValue<number>;
  const reducedMotionSV = (motion?.reducedMotion ?? fbBool) as SharedValue<boolean>;
  const focusedScrollersSV = (motion?.focusedScrollers ?? fbFocused) as SharedValue<readonly string[] | null>;
  const notifyDiscrete = motion?.notifyDiscreteFromUI ?? null;

  const animatedHandler = useAnimatedScrollHandler(
    {
      onScroll: (event) => {
        "worklet";
        if (!hasMotion) return;
        const topContentInset = topContentInsetSV.get();
        const bottomContentInset = bottomContentInsetSV.get();
        const maxScrollY = Math.max(
          0,
          event.contentSize.height + topContentInset + bottomContentInset - event.layoutMeasurement.height,
        );
        // Past this offset the end of the content is in view, whatever bar or
        // inset lies below it: only the travel up to here moves the header.
        const contentEndY = event.contentSize.height + topContentInset - event.layoutMeasurement.height;
        const focused = focusedScrollersSV.get();
        if (focused !== null && !focused.includes(scrollerId)) {
          // Another screen drives the header. Keep the offset for its return.
          localClampedY.set(clampScrollY(event.contentOffset.y + topContentInset, maxScrollY));
          return;
        }
        lastMaxScrollY.set(maxScrollY);

        const prevHidden = hiddenSV.get();
        const prevElevated = targetBackdropSV.get() > 0;
        const prev: NativeHeaderMotionState = {
          phase: phaseSV.get(),
          anchorY: anchorYSV.get(),
          scrollY: scrollYSV.get(),
          clampedY: clampedYSV.get(),
          hidden: prevHidden,
          targetTranslateY: targetTranslateYSV.get(),
          animateTranslateY: false,
          targetBackdropOpacity: targetBackdropSV.get(),
          animateBackdrop: false,
        };
        const next = stepNativeHeaderMotion(prev, {
          rawScrollY: event.contentOffset.y,
          topContentInset,
          maxScrollY,
          contentEndY,
          barHeight: barHeightSV.get(),
          topInset: topInsetSV.get(),
          pinnedBackdrop: pinnedBackdropSV.get(),
          reducedMotion: reducedMotionSV.get(),
        });
        localClampedY.set(next.clampedY);
        applyMotionSharedValues(
          phaseSV,
          anchorYSV,
          scrollYSV,
          clampedYSV,
          hiddenSV,
          targetTranslateYSV,
          targetBackdropSV,
          translateYSV,
          backdropOpacitySV,
          prevHidden,
          prevElevated,
          next,
          notifyDiscrete,
        );
      },
      onEndDrag: (event) => {
        "worklet";
        if (!hasMotion) return;
        const focused = focusedScrollersSV.get();
        if (focused !== null && !focused.includes(scrollerId)) return;
        const velocityY = event.velocity ? Math.abs(event.velocity.y) : 0;
        if (velocityY > 0.05) return;
        const prevHidden = hiddenSV.get();
        const prevElevated = targetBackdropSV.get() > 0;
        const prev: NativeHeaderMotionState = {
          phase: phaseSV.get(),
          anchorY: anchorYSV.get(),
          scrollY: scrollYSV.get(),
          clampedY: clampedYSV.get(),
          hidden: prevHidden,
          targetTranslateY: targetTranslateYSV.get(),
          animateTranslateY: false,
          targetBackdropOpacity: targetBackdropSV.get(),
          animateBackdrop: false,
        };
        const next = settleNativeHeaderMotion(prev, {
          maxScrollY: lastMaxScrollY.get(),
          barHeight: barHeightSV.get(),
          pinnedBackdrop: pinnedBackdropSV.get(),
          reducedMotion: reducedMotionSV.get(),
        });
        if (next === prev) return;
        applyMotionSharedValues(
          phaseSV,
          anchorYSV,
          scrollYSV,
          clampedYSV,
          hiddenSV,
          targetTranslateYSV,
          targetBackdropSV,
          translateYSV,
          backdropOpacitySV,
          prevHidden,
          prevElevated,
          next,
          notifyDiscrete,
        );
      },
      onMomentumEnd: () => {
        "worklet";
        if (!hasMotion) return;
        const focused = focusedScrollersSV.get();
        if (focused !== null && !focused.includes(scrollerId)) return;
        const prevHidden = hiddenSV.get();
        const prevElevated = targetBackdropSV.get() > 0;
        const prev: NativeHeaderMotionState = {
          phase: phaseSV.get(),
          anchorY: anchorYSV.get(),
          scrollY: scrollYSV.get(),
          clampedY: clampedYSV.get(),
          hidden: prevHidden,
          targetTranslateY: targetTranslateYSV.get(),
          animateTranslateY: false,
          targetBackdropOpacity: targetBackdropSV.get(),
          animateBackdrop: false,
        };
        const next = settleNativeHeaderMotion(prev, {
          maxScrollY: lastMaxScrollY.get(),
          barHeight: barHeightSV.get(),
          pinnedBackdrop: pinnedBackdropSV.get(),
          reducedMotion: reducedMotionSV.get(),
        });
        if (next === prev) return;
        applyMotionSharedValues(
          phaseSV,
          anchorYSV,
          scrollYSV,
          clampedYSV,
          hiddenSV,
          targetTranslateYSV,
          targetBackdropSV,
          translateYSV,
          backdropOpacitySV,
          prevHidden,
          prevElevated,
          next,
          notifyDiscrete,
        );
      },
    },
    [motion, hasMotion, notifyDiscrete, scrollerId],
  );

  useFocusedScrollerRegistration(motion, scrollerId, localClampedY);

  return hasMotion ? animatedHandler : undefined;
}

type WorkletEventHandlerHolder = {
  workletEventHandler?: {
    registerForEvents: (tag: number) => void;
    unregisterFromEvents: (tag: number) => void;
  };
};

type ObservableAnimatedRef = {
  observe?: (cb: (tag: number | null) => (() => void) | void) => () => void;
};

/**
 * Attach a UI-thread scroll worklet to a plain `FlatList`/`ScrollView` via an
 * animated ref (used by `MediaGrid`, which lives in `@mrmeg/expo-ui` and
 * exposes `ref`). Reuses `useNativeHeaderScrollHandler` so the worklet logic
 * is defined once.
 */
export function useNativeHeaderScrollRef<T = unknown>(options?: { automaticInsets?: boolean }): React.Ref<T> | undefined {
  const animatedHandler = useNativeHeaderScrollHandler(options);
  const animatedRef = useAnimatedRef();
  const hasHandler = animatedHandler !== undefined;

  useEffect(() => {
    if (!hasHandler) return;
    const observe = (animatedRef as unknown as ObservableAnimatedRef).observe;
    const handler = (animatedHandler as unknown as WorkletEventHandlerHolder).workletEventHandler;
    if (!observe || !handler) return;
    return observe((tag) => {
      if (!tag) return;
      handler.registerForEvents(tag);
      return () => {
        handler.unregisterFromEvents(tag);
      };
    });
  }, [hasHandler, animatedRef, animatedHandler]);

  return hasHandler ? (animatedRef as unknown as React.Ref<T>) : undefined;
}

/**
 * Declare that the current screen has content under the header at rest (e.g. an
 * inverted chat list): pins the full-strength header backdrop and disables
 * auto-hiding on this route.
 */
export function useNativeHeaderPinnedBackdrop(pinned = true): void {
  const { motion } = useNativeHeaderScrollContext();
  useLayoutEffect(() => {
    if (!motion || !pinned) return;
    const wasPinned = motion.pinnedBackdrop.value;
    if (!wasPinned) {
      motion.setPinnedBackdrop(true);
    }
    return () => {
      if (!wasPinned) {
        motion.setPinnedBackdrop(false);
      }
    };
  }, [motion, pinned]);
}

/**
 * UI-thread counter-translation style for an ambient glow mounted inside an iOS
 * `ScrollView` so pulling past the top never exposes a mismatched band (F4).
 */
export function useScreenGlowOverscrollStyle(): StyleProp<ViewStyle> {
  const { motion } = useNativeHeaderScrollContext();
  const insideScrollingBackdrop = useIsInsideScrollingBackdrop();
  const fbNum = useSharedValue(0);
  const active = Platform.OS === "ios" && insideScrollingBackdrop && motion !== null;
  const scrollYSV = (motion?.scrollY ?? fbNum) as SharedValue<number>;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: active ? glowOverscrollTranslateY(scrollYSV.get()) : 0 }],
  }), [active, scrollYSV]);

  return active ? (animatedStyle as unknown as StyleProp<ViewStyle>) : undefined;
}

/**
 * Drop-in `ScrollView` replacement for `Screen scrollComponent` and custom
 * scroll views: binds a Reanimated UI-thread scroll handler to the route's
 * native header and marks children so `ScreenGlow` counter-translates on iOS
 * top overscroll.
 */
export function NativeHeaderScrollView({
  children,
  onScroll,
  scrollEventThrottle,
  ...rest
}: ScrollViewProps) {
  const automaticInsets = rest.contentInsetAdjustmentBehavior === "automatic";
  const animatedOnScroll = useNativeHeaderScrollHandler({ automaticInsets });

  return (
    <Animated.ScrollView
      {...rest}
      scrollEventThrottle={scrollEventThrottle ?? 16}
      onScroll={(animatedOnScroll ?? onScroll) as ScrollViewProps["onScroll"]}
    >
      <ScrollingBackdropContext.Provider value={true}>
        {children}
      </ScrollingBackdropContext.Provider>
    </Animated.ScrollView>
  );
}

export function NativeHeaderFlatList<ItemT>({
  onScroll,
  scrollEventThrottle,
  ...rest
}: FlatListProps<ItemT>) {
  const automaticInsets = rest.contentInsetAdjustmentBehavior === "automatic";
  const animatedOnScroll = useNativeHeaderScrollHandler({ automaticInsets });
  const AnimatedFlatList = Animated.FlatList as unknown as React.ComponentType<FlatListProps<ItemT>>;

  return (
    <AnimatedFlatList
      {...rest}
      scrollEventThrottle={scrollEventThrottle ?? 16}
      onScroll={(animatedOnScroll ?? onScroll) as FlatListProps<ItemT>["onScroll"]}
    />
  );
}

export function NativeHeaderSectionList<ItemT, SectionT = Record<string, unknown>>({
  onScroll,
  scrollEventThrottle,
  ...rest
}: SectionListProps<ItemT, SectionT>) {
  const automaticInsets = rest.contentInsetAdjustmentBehavior === "automatic";
  const animatedOnScroll = useNativeHeaderScrollHandler({ automaticInsets });
  const TypedSectionList = AnimatedSectionList as unknown as React.ComponentType<
    SectionListProps<ItemT, SectionT>
  >;

  return (
    <TypedSectionList
      {...rest}
      scrollEventThrottle={scrollEventThrottle ?? 16}
      onScroll={(animatedOnScroll ?? onScroll) as SectionListProps<ItemT, SectionT>["onScroll"]}
    />
  );
}

/**
 * Wraps an inline ambient glow inside a scrolling view so pulling past the top
 * on iOS keeps the glow pinned to the top edge of the screen (F4).
 */
export function OverscrollPinnedBackdrop({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const overscrollStyle = useScreenGlowOverscrollStyle();
  return (
    <Animated.View style={[style, overscrollStyle]} aria-hidden>
      {children}
    </Animated.View>
  );
}
