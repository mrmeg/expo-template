import type { NativeHeaderPhase } from "@/client/logic/navigation/topBarAutoHide";

export interface MutableNumberLike<T> {
  value: T;
  get?: () => T;
  set?: (next: T) => void;
}

export interface NativeHeaderDiscreteState {
  hidden: boolean;
  pinnedBackdrop: boolean;
  elevated: boolean;
  phase: NativeHeaderPhase;
  lastY: number;
}

export interface NativeHeaderRouteMotion {
  /** UI-thread shared values (Reanimated `makeMutable` on native, plain mutables on web/tests). */
  phase: MutableNumberLike<NativeHeaderPhase>;
  anchorY: MutableNumberLike<number>;
  scrollY: MutableNumberLike<number>;
  clampedY: MutableNumberLike<number>;
  hidden: MutableNumberLike<boolean>;
  targetTranslateY: MutableNumberLike<number>;
  targetBackdropOpacity: MutableNumberLike<number>;
  translateY: MutableNumberLike<number>;
  backdropOpacity: MutableNumberLike<number>;
  pinnedBackdrop: MutableNumberLike<boolean>;
  barHeight: MutableNumberLike<number>;
  topInset: MutableNumberLike<number>;
  reducedMotion: MutableNumberLike<boolean>;
  /**
   * Ids of the scroll views on the focused screen, the only ones that move the
   * header; `null` until one has been focused. Native only.
   */
  focusedScrollers?: MutableNumberLike<readonly string[] | null>;

  /** Discrete state (fires only when `hidden`, `elevated`, or `pinnedBackdrop` flips). */
  getDiscreteState: () => NativeHeaderDiscreteState;
  subscribeDiscrete: (listener: (state: NativeHeaderDiscreteState) => void) => () => void;
  /** Called from UI-thread worklets via `runOnJS` when discrete state flips. */
  notifyDiscreteFromUI: (hidden: boolean, elevated: boolean, phase: NativeHeaderPhase, lastY: number) => void;

  /** Sync layout & accessibility metrics from `NativeAutoHideHeader`. */
  syncLayoutMetrics: (barHeight: number, topInset: number, reducedMotion: boolean) => void;
  /** Pin or unpin the header's full-strength backdrop (F1: inverted lists). */
  setPinnedBackdrop: (pinned: boolean) => void;
  /** Register a focused scroll view's current clamped offset getter for tab/focus reveal sync. */
  registerFocusedOffsetGetter: (getter: () => number, scrollerId?: string) => () => void;
  /** Reveal the header at an explicit scroll offset or the active focused scroll view's offset. */
  reveal: (scrollY?: number, maxScrollY?: number) => void;
  /** JS-thread fallback reporter (used by `ScreenChromeContext.onScroll` and unit tests). */
  reportScrollJS: (metrics: { y: number; maxY: number }, options?: { topContentInset?: number; barHeight?: number }) => void;
  /** JS-thread settle fallback (ends a mid-top drag cleanly). */
  settleJS: (maxScrollY: number) => void;
}

export interface NativeHeaderScrollContextValue {
  motion: NativeHeaderRouteMotion | null;
  isTabRoute: boolean;
}
