import type { ScreenScrollMetrics } from "@mrmeg/expo-ui/state";
import {
  INITIAL_NATIVE_HEADER_STATE,
  nextNativeHeaderState,
  revealNativeHeader,
  type NativeHeaderScrollState,
} from "@/client/logic/navigation/topBarAutoHide";

type Listener = (state: NativeHeaderScrollState) => void;

interface RouteHeaderEntry {
  state: NativeHeaderScrollState;
  listeners: Set<Listener>;
}

/** Minimum scroll travel (pt) before flipping direction on native touch scroll. */
const NATIVE_MIN_SCROLL_DELTA = 4;

/**
 * Per-stack registry pairing each route's scroll events (`screenLayout`) with
 * its rendered header (`Stack`'s `header` option) without React re-renders per
 * scroll frame. Listeners fire only when `hidden` or `elevated` actually flips.
 */
export interface NativeHeaderRegistry {
  getState: (routeKey: string) => NativeHeaderScrollState;
  subscribe: (routeKey: string, listener: Listener) => () => void;
  reportScroll: (routeKey: string, metrics: ScreenScrollMetrics, revealZone: number) => void;
  reveal: (routeKey: string) => void;
}

export function createNativeHeaderRegistry(): NativeHeaderRegistry {
  const entries = new Map<string, RouteHeaderEntry>();

  const ensure = (routeKey: string): RouteHeaderEntry => {
    let entry = entries.get(routeKey);
    if (!entry) {
      entry = { state: INITIAL_NATIVE_HEADER_STATE, listeners: new Set() };
      entries.set(routeKey, entry);
    }
    return entry;
  };

  const notifyIfChanged = (entry: RouteHeaderEntry, next: NativeHeaderScrollState) => {
    const prev = entry.state;
    entry.state = next;
    if (prev.hidden !== next.hidden || prev.elevated !== next.elevated) {
      for (const listener of entry.listeners) {
        listener(next);
      }
    }
  };

  return {
    getState(routeKey) {
      return entries.get(routeKey)?.state ?? INITIAL_NATIVE_HEADER_STATE;
    },
    subscribe(routeKey, listener) {
      const entry = ensure(routeKey);
      entry.listeners.add(listener);
      return () => {
        entry.listeners.delete(listener);
        if (entry.listeners.size === 0) {
          entries.delete(routeKey);
        }
      };
    },
    reportScroll(routeKey, metrics, revealZone) {
      const entry = ensure(routeKey);
      const next = nextNativeHeaderState(entry.state, {
        scrollY: metrics.y,
        maxScrollY: metrics.maxY,
        revealZone,
        pinned: false,
        minDelta: NATIVE_MIN_SCROLL_DELTA,
      });
      notifyIfChanged(entry, next);
    },
    reveal(routeKey) {
      const entry = entries.get(routeKey);
      if (!entry) return;
      notifyIfChanged(entry, revealNativeHeader(0, 0));
    },
  };
}
