import React, { createContext, useContext, type ReactNode } from "react";
import {
  FlatList,
  ScrollView,
  SectionList,
  View,
  type FlatListProps,
  type ScrollViewProps,
  type SectionListProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  createInitialNativeHeaderMotion,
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
  return (
    <NativeHeaderScrollContext.Provider value={{ motion, isTabRoute }}>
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

function makePlainMutable<T>(initial: T) {
  const box = {
    value: initial,
    get: () => box.value,
    set: (next: T) => {
      box.value = next;
    },
  };
  return box;
}

/**
 * Web/non-native fallback for route motion state (never used on web's layout,
 * kept pure and Reanimated-free so web bundles never pull in Reanimated).
 */
export function createNativeHeaderRouteMotion(
  initialPinnedBackdrop = false,
  initialBarHeight = 44,
  initialTopInset = 0,
): NativeHeaderRouteMotion {
  const init = createInitialNativeHeaderMotion(initialPinnedBackdrop);
  const phase = makePlainMutable<NativeHeaderPhase>(init.phase);
  const anchorY = makePlainMutable(init.anchorY);
  const scrollY = makePlainMutable(init.scrollY);
  const clampedY = makePlainMutable(init.clampedY);
  const hidden = makePlainMutable(init.hidden);
  const targetTranslateY = makePlainMutable(init.targetTranslateY);
  const targetBackdropOpacity = makePlainMutable(init.targetBackdropOpacity);
  const translateY = makePlainMutable(init.targetTranslateY);
  const backdropOpacity = makePlainMutable(init.targetBackdropOpacity);
  const pinnedBackdrop = makePlainMutable(initialPinnedBackdrop);
  const barHeight = makePlainMutable(initialBarHeight);
  const topInset = makePlainMutable(initialTopInset);
  const reducedMotion = makePlainMutable(false);

  const listeners = new Set<(state: NativeHeaderDiscreteState) => void>();
  const focusedOffsetGetters: Array<() => number> = [];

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

  const applySync = (next: NativeHeaderMotionState) => {
    phase.value = next.phase;
    anchorY.value = next.anchorY;
    scrollY.value = next.scrollY;
    clampedY.value = next.clampedY;
    hidden.value = next.hidden;
    targetTranslateY.value = next.targetTranslateY;
    targetBackdropOpacity.value = next.targetBackdropOpacity;
    translateY.value = next.targetTranslateY;
    backdropOpacity.value = next.targetBackdropOpacity;
    emitIfChanged({
      hidden: next.hidden,
      pinnedBackdrop: pinnedBackdrop.value,
      elevated: next.targetBackdropOpacity > 0,
      phase: next.phase,
      lastY: next.anchorY,
    });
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
    getDiscreteState: () => discrete,
    subscribeDiscrete(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notifyDiscreteFromUI(nextHidden, nextElevated, nextPhase, nextLastY) {
      emitIfChanged({
        hidden: nextHidden,
        pinnedBackdrop: pinnedBackdrop.value,
        elevated: nextElevated,
        phase: nextPhase,
        lastY: nextLastY,
      });
    },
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
      applySync(next);
    },
    registerFocusedOffsetGetter(getter) {
      focusedOffsetGetters.push(getter);
      return () => {
        const idx = focusedOffsetGetters.lastIndexOf(getter);
        if (idx >= 0) focusedOffsetGetters.splice(idx, 1);
      };
    },
    reveal(explicitScrollY, maxScrollY = Number.MAX_SAFE_INTEGER) {
      const activeGetter = focusedOffsetGetters[focusedOffsetGetters.length - 1];
      const y = explicitScrollY !== undefined ? explicitScrollY : (activeGetter ? activeGetter() : 0);
      const next = revealNativeHeaderMotion(y, maxScrollY, { pinnedBackdrop: pinnedBackdrop.value });
      applySync(next);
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
      applySync(next);
    },
    settleJS(maxScrollY) {
      const next = settleNativeHeaderMotion(readCurrentMotion(), {
        maxScrollY,
        barHeight: barHeight.value,
        pinnedBackdrop: pinnedBackdrop.value,
        reducedMotion: reducedMotion.value,
      });
      applySync(next);
    },
  };
}

/** Web no-op: returns `undefined` so web uses browser scrolling untouched. */
export function useNativeHeaderScrollHandler(options?: { automaticInsets?: boolean }): undefined {
  void options;
  return undefined;
}

/** Web no-op: returns `undefined`. */
export function useNativeHeaderScrollRef<T = unknown>(options?: { automaticInsets?: boolean }): React.Ref<T> | undefined {
  void options;
  return undefined;
}

/** Web no-op: native stack header is not rendered on web. */
export function useNativeHeaderPinnedBackdrop(pinned = true): void {
  void pinned;
}

/** Web no-op: returns `undefined`. */
export function useScreenGlowOverscrollStyle(): StyleProp<ViewStyle> {
  return undefined;
}

export function NativeHeaderScrollView(props: ScrollViewProps) {
  return <ScrollView {...props} />;
}

export function NativeHeaderFlatList<ItemT>(props: FlatListProps<ItemT>) {
  return <FlatList<ItemT> {...props} />;
}

export function NativeHeaderSectionList<ItemT, SectionT = Record<string, unknown>>(
  props: SectionListProps<ItemT, SectionT>,
) {
  return <SectionList<ItemT, SectionT> {...props} />;
}

export function OverscrollPinnedBackdrop({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  return (
    <View style={style} aria-hidden>
      {children}
    </View>
  );
}
