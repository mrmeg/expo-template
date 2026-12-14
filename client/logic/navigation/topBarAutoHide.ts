/**
 * The phone-width web top bar's hide-on-scroll rule (WebNavShell, overlay
 * mode, under web document scrolling): it slides away while the page scrolls
 * down and comes back on any scroll up. Framework-free so it can be tested
 * without a browser; `client/features/navigation/webPageScroll.ts` feeds it the
 * document's scroll offset.
 */

export interface TopBarScrollState {
  /** Whether the bar is slid away. */
  hidden: boolean;
  /** The clamped offset the last direction decision was made at. */
  lastY: number;
}

export interface TopBarScrollInput {
  /** `window.scrollY`, unclamped: iOS rubber-banding reports values past either end. */
  scrollY: number;
  /** The largest real offset, `scrollHeight - innerHeight`. */
  maxScrollY: number;
  /** Within this distance of the top the bar always shows (its own height). */
  revealZone: number;
  /** Forces the bar on, whatever the scroll does: the drawer is open. */
  pinned: boolean;
  /**
   * Movement smaller than this keeps the current state and accumulates, so
   * sub-pixel jitter cannot flip the bar but a slow scroll still does.
   * @default 1
   */
  minDelta?: number;
}

export const INITIAL_TOP_BAR_STATE: TopBarScrollState = { hidden: false, lastY: 0 };

/** The offset clamped to the real scroll range, so overscroll never reads as a direction change. */
export function clampScrollY(scrollY: number, maxScrollY: number): number {
  "worklet";
  return Math.min(Math.max(scrollY, 0), Math.max(maxScrollY, 0));
}

export function nextTopBarState(
  previous: TopBarScrollState,
  { scrollY, maxScrollY, revealZone, pinned, minDelta = 1 }: TopBarScrollInput,
): TopBarScrollState {
  const y = clampScrollY(scrollY, maxScrollY);
  if (pinned || y <= revealZone) return { hidden: false, lastY: y };
  const delta = y - previous.lastY;
  if (Math.abs(delta) < minDelta) return previous;
  return { hidden: delta > 0, lastY: y };
}

/** Shown, anchored at the current offset: after a route change restores or resets the scroll. */
export function revealTopBar(scrollY: number, maxScrollY: number): TopBarScrollState {
  return { hidden: false, lastY: clampScrollY(scrollY, maxScrollY) };
}

export interface NativeHeaderScrollState extends TopBarScrollState {
  /** True once scrolled past the top zone so a revealed header shows its backdrop. */
  elevated: boolean;
}

export interface NativeHeaderScrollInput extends TopBarScrollInput {
  /** Vertical offset after which a revealed header shows its translucent backdrop. @default 12 */
  elevateThreshold?: number;
}

export const INITIAL_NATIVE_HEADER_STATE: NativeHeaderScrollState = {
  hidden: false,
  elevated: false,
  lastY: 0,
};

/**
 * Scroll-linked visibility and backdrop elevation for native transparent stack
 * headers: transparent at the top of the screen, hidden when scrolling down,
 * and revealed with a translucent/solid backdrop when scrolling back up.
 */
export function nextNativeHeaderState(
  previous: NativeHeaderScrollState,
  input: NativeHeaderScrollInput,
): NativeHeaderScrollState {
  const y = clampScrollY(input.scrollY, input.maxScrollY);
  const elevated = y > (input.elevateThreshold ?? 12);
  const next = nextTopBarState(previous, input);
  return { hidden: next.hidden, elevated, lastY: next.lastY };
}

/** Shown and anchored at the given scroll offset (defaulting to the top of the screen). */
export function revealNativeHeader(
  scrollY = 0,
  maxScrollY = 0,
  elevateThreshold = 12,
): NativeHeaderScrollState {
  const y = clampScrollY(scrollY, maxScrollY);
  return { hidden: false, elevated: y > elevateThreshold, lastY: y };
}

/** Normalized scroll offset (pt) at or below which a page is considered at its top. */
export const NATIVE_HEADER_TOP_EPSILON = 1;

/** Minimum vertical travel (pt) before flipping between hidden and revealed mid-page. */
export const NATIVE_HEADER_MIN_DELTA = 4;

/** Vertical header travel (pt) over which the status-bar veil ramps from 0 to 1. */
export const NATIVE_HEADER_VEIL_RAMP = 16;

export type NativeHeaderPhase = "pinned" | "top" | "hidden" | "revealed";

export interface NativeHeaderMotionState {
  /** Current phase of the native header state machine. */
  phase: NativeHeaderPhase;
  /** Clamped normalized offset where the last direction decision was made. */
  anchorY: number;
  /** Unclamped normalized vertical offset (`rawScrollY + topContentInset`); negative on top pull. */
  scrollY: number;
  /** Clamped normalized vertical offset in `[0, maxScrollY]`. */
  clampedY: number;
  /** True once latched hidden (`phase === "hidden"`). */
  hidden: boolean;
  /** Target header translateY in `[-barHeight, 0]` (`0` under Reduce Motion). */
  targetTranslateY: number;
  /** True when the slide transition should animate with timing rather than track 1:1. */
  animateTranslateY: boolean;
  /** Target backdrop opacity in `[0, 1]`. */
  targetBackdropOpacity: number;
  /** True only when fading the backdrop out upon returning to the top; turning on is always immediate. */
  animateBackdrop: boolean;
}

export interface NativeHeaderScrollFrameInput {
  /** Raw `contentOffset.y` reported by the scroll view (negative at rest when iOS automatic insets apply, or on overscroll). */
  rawScrollY: number;
  /** Resting top inset UIKit adds when `contentInsetAdjustmentBehavior="automatic"` (`insets.top` on iOS, else `0`). */
  topContentInset?: number;
  /** Maximum scrollable travel past rest (`>= 0`). */
  maxScrollY: number;
  /**
   * Normalized offset at which the content's last point comes into view, no
   * bottom inset counted. From there on the header holds: the last stretch of
   * travel and the bounce past it say nothing about where the reader is going,
   * and how long that stretch is depends on the platform's tab bar. Never
   * taken as less than `barHeight`, so a page short enough to fit still hides
   * the header once it has scrolled a header's height.
   * @default maxScrollY
   */
  contentEndY?: number;
  /** Navigation bar height below the status bar (`44` iOS, `56` Android). */
  barHeight: number;
  /** Top safe-area / status-bar height (`insets.top`). */
  topInset: number;
  /** True on screens with content under the header at rest (e.g. inverted Chat): keeps full backdrop and never hides. */
  pinnedBackdrop?: boolean;
  /** True when OS Reduce Motion is enabled: hides/shows without sliding. */
  reducedMotion?: boolean;
  /** Minimum travel (pt) before flipping between hidden and revealed mid-page. @default 4 */
  minDelta?: number;
}

export interface NativeHeaderSettleInput {
  maxScrollY: number;
  barHeight: number;
  pinnedBackdrop?: boolean;
  reducedMotion?: boolean;
}

export interface NativeHeaderVisualsInput {
  /** Live animated `translateY` in `[-barHeight, 0]`. */
  translateY: number;
  /** Live animated `backdropOpacity` in `[0, 1]`. */
  backdropOpacity: number;
  /** Unclamped normalized scroll offset (`rawScrollY + topContentInset`). */
  scrollY: number;
  /** Whether the header state machine is hidden (`phase === "hidden"`). */
  hidden: boolean;
  /** Navigation bar height below the status bar (`44` iOS, `56` Android). */
  barHeight: number;
  /** Top safe-area / status-bar height (`insets.top`). */
  topInset: number;
  /** True on pinned-backdrop screens. */
  pinnedBackdrop?: boolean;
  /** True when OS Reduce Motion is enabled. */
  reducedMotion?: boolean;
}

export interface NativeHeaderVisuals {
  /** Applied vertical translation in points (`<= 0`). */
  translateY: number;
  /** Applied outer header wrapper opacity (`1` whenever any part is visible so backdrops are never diluted). */
  wrapperOpacity: number;
  /** Applied backdrop layer opacity in `[0, 1]`. */
  backdropOpacity: number;
  /** Applied status-bar veil opacity in `[0, 1]`. */
  statusBarVeilOpacity: number;
  /** Combined backdrop strength visible behind the header controls (`wrapperOpacity * backdropOpacity`). */
  effectiveBackdropOpacity: number;
  /** Counter-translation for a scrolling screen's ambient glow during top overscroll (`<= 0`). */
  glowOverscrollTranslateY: number;
}

/**
 * Counter-translation applied on iOS to an ambient glow mounted inside a
 * `ScrollView` so pulling past the top never scrolls the glow's top edge into
 * the viewport and opens a mismatched band.
 */
export function glowOverscrollTranslateY(normalizedScrollY: number): number {
  "worklet";
  return normalizedScrollY < 0 ? normalizedScrollY : 0;
}

/** Initial UI-thread motion state for a native stack header. */
export function createInitialNativeHeaderMotion(pinnedBackdrop = false): NativeHeaderMotionState {
  "worklet";
  if (pinnedBackdrop) {
    return {
      phase: "pinned",
      anchorY: 0,
      scrollY: 0,
      clampedY: 0,
      hidden: false,
      targetTranslateY: 0,
      animateTranslateY: false,
      targetBackdropOpacity: 1,
      animateBackdrop: false,
    };
  }
  return {
    phase: "top",
    anchorY: 0,
    scrollY: 0,
    clampedY: 0,
    hidden: false,
    targetTranslateY: 0,
    animateTranslateY: false,
    targetBackdropOpacity: 0,
    animateBackdrop: false,
  };
}

/**
 * Pure per-frame UI-thread state transition for the native stack header.
 *
 * - Pinned screens (inverted lists / content under header at rest) keep full
 *   backdrop strength (`1`) and never auto-hide.
 * - Starting from the top under normal motion, the transparent header moves
 *   1:1 with the page (`targetTranslateY = -clampedY`) so page content never
 *   crosses behind the title or controls at any drag or flick speed, and no
 *   backdrop flashes in only to slide away. Once `clampedY >= barHeight`, it
 *   latches into `"hidden"` with `targetBackdropOpacity = 1` pre-armed.
 * - Under Reduce Motion, the header never slides (`targetTranslateY = 0`);
 *   leaving the top immediately enables full backdrop (`1`) until `barHeight`,
 *   where it hides via opacity.
 * - Once the end of the content is in view (`contentEndY`), a hidden or
 *   revealed header stays as it is: pulling past the end and the bounce back
 *   change nothing.
 * - Revealing on an upward scroll enters `"revealed"` with `targetBackdropOpacity = 1`
 *   and `animateBackdrop = false`, so the backdrop is already at full strength
 *   on the first visible frame; returning to the top fades the backdrop back
 *   to transparent.
 */
export function stepNativeHeaderMotion(
  previous: NativeHeaderMotionState,
  input: NativeHeaderScrollFrameInput,
): NativeHeaderMotionState {
  "worklet";
  const topContentInset = input.topContentInset ?? 0;
  const scrollY = input.rawScrollY + topContentInset;
  const maxScrollY = Math.max(0, input.maxScrollY);
  const clampedY = clampScrollY(scrollY, maxScrollY);
  const barHeight = Math.max(1, input.barHeight);
  // Directions are read from this offset. It stands still once the content's
  // end is in view, so nothing past that point counts as a scroll up or down.
  const directionY = Math.min(clampedY, Math.max(barHeight, input.contentEndY ?? maxScrollY));
  const pinnedBackdrop = input.pinnedBackdrop ?? false;
  const reducedMotion = input.reducedMotion ?? false;
  const minDelta = input.minDelta ?? NATIVE_HEADER_MIN_DELTA;

  if (pinnedBackdrop) {
    return {
      phase: "pinned",
      anchorY: clampedY,
      scrollY,
      clampedY,
      hidden: false,
      targetTranslateY: 0,
      animateTranslateY: false,
      targetBackdropOpacity: 1,
      animateBackdrop: false,
    };
  }

  if (clampedY <= NATIVE_HEADER_TOP_EPSILON) {
    const wasRevealed = previous.phase === "revealed";
    const wasHidden = previous.phase === "hidden";
    return {
      phase: "top",
      anchorY: 0,
      scrollY,
      clampedY,
      hidden: false,
      targetTranslateY: 0,
      animateTranslateY: wasHidden && !reducedMotion,
      targetBackdropOpacity: 0,
      animateBackdrop: wasRevealed && !reducedMotion,
    };
  }

  if (previous.phase === "top" || previous.phase === "pinned") {
    if (directionY >= barHeight) {
      return {
        phase: "hidden",
        anchorY: directionY,
        scrollY,
        clampedY,
        hidden: true,
        targetTranslateY: reducedMotion ? 0 : -barHeight,
        animateTranslateY: false,
        targetBackdropOpacity: 1,
        animateBackdrop: false,
      };
    }
    return {
      phase: "top",
      anchorY: directionY,
      scrollY,
      clampedY,
      hidden: false,
      targetTranslateY: reducedMotion ? 0 : -Math.min(clampedY, barHeight),
      animateTranslateY: false,
      targetBackdropOpacity: reducedMotion ? 1 : 0,
      animateBackdrop: false,
    };
  }

  if (previous.phase === "hidden") {
    const delta = directionY - previous.anchorY;
    if (delta <= -minDelta) {
      return {
        phase: "revealed",
        anchorY: directionY,
        scrollY,
        clampedY,
        hidden: false,
        targetTranslateY: 0,
        animateTranslateY: !reducedMotion,
        targetBackdropOpacity: 1,
        animateBackdrop: false,
      };
    }
    return {
      phase: "hidden",
      anchorY: delta > 0 ? directionY : previous.anchorY,
      scrollY,
      clampedY,
      hidden: true,
      targetTranslateY: reducedMotion ? 0 : -barHeight,
      animateTranslateY: false,
      targetBackdropOpacity: 1,
      animateBackdrop: false,
    };
  }

  // previous.phase === "revealed"
  const delta = directionY - previous.anchorY;
  if (delta >= minDelta && directionY >= barHeight) {
    return {
      phase: "hidden",
      anchorY: directionY,
      scrollY,
      clampedY,
      hidden: true,
      targetTranslateY: reducedMotion ? 0 : -barHeight,
      animateTranslateY: !reducedMotion,
      targetBackdropOpacity: 1,
      animateBackdrop: false,
    };
  }
  return {
    phase: "revealed",
    anchorY: delta < 0 ? directionY : previous.anchorY,
    scrollY,
    clampedY,
    hidden: false,
    targetTranslateY: 0,
    animateTranslateY: false,
    targetBackdropOpacity: 1,
    animateBackdrop: false,
  };
}

/**
 * Settle a header if the user ends a drag midway through the top-tracking zone
 * (`0 < clampedY < barHeight`), so the header never rests half-tucked.
 */
export function settleNativeHeaderMotion(
  previous: NativeHeaderMotionState,
  input: NativeHeaderSettleInput,
): NativeHeaderMotionState {
  "worklet";
  if (input.pinnedBackdrop || previous.phase !== "top") {
    return previous;
  }
  const barHeight = Math.max(1, input.barHeight);
  const maxScrollY = Math.max(0, input.maxScrollY);
  const reducedMotion = input.reducedMotion ?? false;
  if (previous.clampedY <= NATIVE_HEADER_TOP_EPSILON) {
    return previous;
  }
  if (previous.clampedY >= barHeight * 0.5 && maxScrollY >= barHeight) {
    return {
      ...previous,
      phase: "hidden",
      hidden: true,
      targetTranslateY: reducedMotion ? 0 : -barHeight,
      animateTranslateY: !reducedMotion,
      targetBackdropOpacity: 1,
      animateBackdrop: false,
    };
  }
  return {
    ...previous,
    phase: "revealed",
    hidden: false,
    targetTranslateY: 0,
    animateTranslateY: !reducedMotion,
    targetBackdropOpacity: 1,
    animateBackdrop: false,
  };
}

/**
 * Reveal and re-anchor the header at a known scroll offset (for example on tab
 * focus or returning Back to a tab screen). Keeps a scrolled tab's backdrop on
 * and a top-of-page tab transparent, never leaving it stuck hidden.
 */
export function revealNativeHeaderMotion(
  scrollY = 0,
  maxScrollY = Number.MAX_SAFE_INTEGER,
  options: { pinnedBackdrop?: boolean } = {},
): NativeHeaderMotionState {
  "worklet";
  const pinnedBackdrop = options.pinnedBackdrop ?? false;
  const clampedY = clampScrollY(scrollY, maxScrollY);
  if (pinnedBackdrop) {
    return {
      phase: "pinned",
      anchorY: clampedY,
      scrollY: clampedY,
      clampedY,
      hidden: false,
      targetTranslateY: 0,
      animateTranslateY: false,
      targetBackdropOpacity: 1,
      animateBackdrop: false,
    };
  }
  if (clampedY <= NATIVE_HEADER_TOP_EPSILON) {
    return {
      phase: "top",
      anchorY: 0,
      scrollY: clampedY,
      clampedY,
      hidden: false,
      targetTranslateY: 0,
      animateTranslateY: false,
      targetBackdropOpacity: 0,
      animateBackdrop: false,
    };
  }
  return {
    phase: "revealed",
    anchorY: clampedY,
    scrollY: clampedY,
    clampedY,
    hidden: false,
    targetTranslateY: 0,
    animateTranslateY: false,
    targetBackdropOpacity: 1,
    animateBackdrop: false,
  };
}

/**
 * Pure frame mapping from live shared values to rendered header styles.
 * Called directly from `useAnimatedStyle` worklets and asserted frame-by-frame
 * in unit tests.
 */
export function resolveNativeHeaderVisuals(input: NativeHeaderVisualsInput): NativeHeaderVisuals {
  "worklet";
  const barHeight = Math.max(1, input.barHeight);
  const topInset = Math.max(0, input.topInset);
  const pinnedBackdrop = input.pinnedBackdrop ?? false;
  const reducedMotion = input.reducedMotion ?? false;
  const glowTranslateY = glowOverscrollTranslateY(input.scrollY);

  if (pinnedBackdrop) {
    return {
      translateY: 0,
      wrapperOpacity: 1,
      backdropOpacity: 1,
      statusBarVeilOpacity: 0,
      effectiveBackdropOpacity: 1,
      glowOverscrollTranslateY: glowTranslateY,
    };
  }

  if (reducedMotion) {
    const wrapperOpacity = input.hidden ? 0 : 1;
    const backdropOpacity = Math.min(Math.max(input.backdropOpacity, 0), 1);
    return {
      translateY: 0,
      wrapperOpacity,
      backdropOpacity,
      statusBarVeilOpacity: topInset > 0 && input.hidden ? 1 : 0,
      effectiveBackdropOpacity: wrapperOpacity * backdropOpacity,
      glowOverscrollTranslateY: glowTranslateY,
    };
  }

  const translateY = Math.min(0, Math.max(-barHeight, input.translateY));
  const backdropOpacity = Math.min(Math.max(input.backdropOpacity, 0), 1);
  const wrapperOpacity = translateY <= -barHeight + 0.5 ? 0 : 1;
  const statusBarVeilOpacity =
    topInset > 0
      ? Math.min(1, Math.max(0, -translateY / NATIVE_HEADER_VEIL_RAMP))
      : 0;

  return {
    translateY,
    wrapperOpacity,
    backdropOpacity,
    statusBarVeilOpacity,
    effectiveBackdropOpacity: wrapperOpacity * backdropOpacity,
    glowOverscrollTranslateY: glowTranslateY,
  };
}
