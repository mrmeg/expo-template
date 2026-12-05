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
