import { Platform } from "react-native";
import type { ScreenScrollMetrics } from "@mrmeg/expo-ui/state";
import {
  createNativeHeaderRouteMotion,
  type NativeHeaderDiscreteState,
  type NativeHeaderRouteMotion,
} from "@/client/lib/navigation/nativeHeaderScroll";
import type { NativeHeaderScrollState } from "@/client/logic/navigation/topBarAutoHide";

export type NativeHeaderRouteState = NativeHeaderScrollState & NativeHeaderDiscreteState;

type Listener = (state: NativeHeaderRouteState) => void;

interface RouteHeaderEntry {
  motion: NativeHeaderRouteMotion;
  listeners: Set<Listener>;
  unsubscribeMotion: () => void;
}

const DEFAULT_BAR_HEIGHT = Platform.OS === "ios" ? 44 : 56;

const DEFAULT_ROUTE_STATE: NativeHeaderRouteState = {
  hidden: false,
  elevated: false,
  lastY: 0,
  phase: "top",
  pinnedBackdrop: false,
};

const DEFAULT_PINNED_ROUTE_STATE: NativeHeaderRouteState = {
  hidden: false,
  elevated: true,
  lastY: 0,
  phase: "pinned",
  pinnedBackdrop: true,
};

export interface NativeHeaderRouteOptions {
  pinnedBackdrop?: boolean;
}

/**
 * Per-stack registry pairing each route's UI-thread scroll motion
 * (`screenLayout` / scroll views) with its rendered header (`Stack`'s `header`
 * option) with zero React re-renders per scroll frame. Discrete listeners fire
 * only when `hidden`, `elevated`, or `pinnedBackdrop` actually flips.
 */
export interface NativeHeaderRegistry {
  getState: (routeKey: string, options?: NativeHeaderRouteOptions) => NativeHeaderRouteState;
  getMotion: (routeKey: string, options?: NativeHeaderRouteOptions) => NativeHeaderRouteMotion;
  subscribe: (routeKey: string, listener: Listener, options?: NativeHeaderRouteOptions) => () => void;
  setPinnedBackdrop: (routeKey: string, pinned: boolean) => void;
  reportScroll: (routeKey: string, metrics: ScreenScrollMetrics, revealZone?: number) => void;
  reveal: (routeKey: string, scrollY?: number) => void;
}

export function createNativeHeaderRegistry(): NativeHeaderRegistry {
  const entries = new Map<string, RouteHeaderEntry>();

  const ensure = (routeKey: string, options?: NativeHeaderRouteOptions): RouteHeaderEntry => {
    let entry = entries.get(routeKey);
    if (!entry) {
      const motion = createNativeHeaderRouteMotion(
        options?.pinnedBackdrop ?? false,
        DEFAULT_BAR_HEIGHT,
        0,
      );
      const listeners = new Set<Listener>();
      const unsubscribeMotion = motion.subscribeDiscrete((state) => {
        for (const listener of listeners) {
          listener(state);
        }
      });
      entry = { motion, listeners, unsubscribeMotion };
      entries.set(routeKey, entry);
    } else if (options?.pinnedBackdrop && !entry.motion.pinnedBackdrop.value) {
      entry.motion.setPinnedBackdrop(true);
    }
    return entry;
  };

  return {
    getState(routeKey, options) {
      const existing = entries.get(routeKey);
      if (existing) return existing.motion.getDiscreteState();
      return options?.pinnedBackdrop ? DEFAULT_PINNED_ROUTE_STATE : DEFAULT_ROUTE_STATE;
    },
    getMotion(routeKey, options) {
      return ensure(routeKey, options).motion;
    },
    subscribe(routeKey, listener, options) {
      const entry = ensure(routeKey, options);
      entry.listeners.add(listener);
      return () => {
        entry.listeners.delete(listener);
        if (entry.listeners.size === 0) {
          entry.unsubscribeMotion();
          entries.delete(routeKey);
        }
      };
    },
    setPinnedBackdrop(routeKey, pinned) {
      ensure(routeKey, { pinnedBackdrop: pinned }).motion.setPinnedBackdrop(pinned);
    },
    reportScroll(routeKey, metrics) {
      const entry = ensure(routeKey);
      entry.motion.reportScrollJS(metrics);
    },
    reveal(routeKey, scrollY) {
      const entry = entries.get(routeKey);
      if (!entry) return;
      entry.motion.reveal(scrollY);
    },
  };
}
