import {
  INITIAL_NATIVE_HEADER_STATE,
  INITIAL_TOP_BAR_STATE,
  clampScrollY,
  nextNativeHeaderState,
  nextTopBarState,
  revealNativeHeader,
  revealTopBar,
  type TopBarScrollInput,
  type TopBarScrollState,
} from "../topBarAutoHide";

const PAGE = { maxScrollY: 2000, revealZone: 53, pinned: false };

/** Runs a sequence of scroll offsets through the rule, returning each state. */
function run(offsets: number[], extra: Partial<TopBarScrollInput> = {}, start: TopBarScrollState = INITIAL_TOP_BAR_STATE) {
  const states: TopBarScrollState[] = [];
  let state = start;
  for (const scrollY of offsets) {
    state = nextTopBarState(state, { ...PAGE, ...extra, scrollY });
    states.push(state);
  }
  return states;
}

describe("top bar hide-on-scroll", () => {
  it("starts shown", () => {
    expect(INITIAL_TOP_BAR_STATE.hidden).toBe(false);
  });

  it("slides away while the page scrolls down past its own height", () => {
    const states = run([20, 60, 200, 400]);
    expect(states.map((s) => s.hidden)).toEqual([false, true, true, true]);
  });

  it("comes back on any scroll up, however small", () => {
    const [down, up] = run([400, 398]);
    expect(down.hidden).toBe(true);
    expect(up.hidden).toBe(false);
  });

  it("always shows within its own height of the top", () => {
    const states = run([400, 53, 30, 0]);
    expect(states.map((s) => s.hidden)).toEqual([true, false, false, false]);
  });

  it("stays shown while pinned (the drawer is open), whatever the scroll", () => {
    const states = run([300, 600, 900], { pinned: true });
    expect(states.every((s) => !s.hidden)).toBe(true);
  });

  it("ignores sub-pixel jitter but lets slow scrolls accumulate", () => {
    const [hidden] = run([400]);
    // Half a pixel up: below the threshold, keeps the previous state and anchor.
    const jitter = nextTopBarState(hidden, { ...PAGE, scrollY: 399.5 });
    expect(jitter).toBe(hidden);
    // A slow climb that only crosses the threshold over several events.
    const slow = nextTopBarState(nextTopBarState(jitter, { ...PAGE, scrollY: 399.4 }), { ...PAGE, scrollY: 398.9 });
    expect(slow.hidden).toBe(false);
  });

  it("does not read iOS overscroll past either end as a direction change", () => {
    // Rubber-banding past the bottom (2000) then settling back reports a
    // smaller offset; clamped, it is no movement at all.
    const states = run([1990, 2000, 2060, 2000], {});
    expect(states.map((s) => s.hidden)).toEqual([true, true, true, true]);
    // Pulling past the top reads as the top: shown.
    expect(run([400, -40]).map((s) => s.hidden)).toEqual([true, false]);
  });

  it("clamps offsets to the real scroll range", () => {
    expect(clampScrollY(-10, 500)).toBe(0);
    expect(clampScrollY(620, 500)).toBe(500);
    expect(clampScrollY(120, 500)).toBe(120);
    // A page shorter than the window has no range.
    expect(clampScrollY(30, -200)).toBe(0);
  });

  it("re-anchors shown at the current offset after a route change", () => {
    const shown = revealTopBar(700, 2000);
    expect(shown).toEqual({ hidden: false, lastY: 700 });
    // The next scroll down from there hides it again.
    expect(nextTopBarState(shown, { ...PAGE, scrollY: 720 }).hidden).toBe(true);
  });
});

describe("native transparent header scroll state", () => {
  const NATIVE = { maxScrollY: 1600, revealZone: 100, pinned: false, minDelta: 4 };

  it("stays transparent at the top, hides on scroll down, and returns elevated on scroll up", () => {
    let state = INITIAL_NATIVE_HEADER_STATE;
    state = nextNativeHeaderState(state, { ...NATIVE, scrollY: 8 });
    expect(state).toMatchObject({ hidden: false, elevated: false });

    state = nextNativeHeaderState(state, { ...NATIVE, scrollY: 40 });
    expect(state).toMatchObject({ hidden: false, elevated: true });

    state = nextNativeHeaderState(state, { ...NATIVE, scrollY: 220 });
    expect(state).toMatchObject({ hidden: true, elevated: true });

    state = nextNativeHeaderState(state, { ...NATIVE, scrollY: 200 });
    expect(state).toMatchObject({ hidden: false, elevated: true });

    state = nextNativeHeaderState(state, { ...NATIVE, scrollY: 0 });
    expect(state).toMatchObject({ hidden: false, elevated: false });
  });

  it("reveals transparently at the top on reset", () => {
    expect(revealNativeHeader()).toEqual({ hidden: false, elevated: false, lastY: 0 });
    expect(revealNativeHeader(250, 1000)).toEqual({ hidden: false, elevated: true, lastY: 250 });
  });
});
