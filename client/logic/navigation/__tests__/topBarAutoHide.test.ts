import {
  INITIAL_NATIVE_HEADER_STATE,
  INITIAL_TOP_BAR_STATE,
  NATIVE_HEADER_VEIL_RAMP,
  clampScrollY,
  createInitialNativeHeaderMotion,
  glowOverscrollTranslateY,
  nextNativeHeaderState,
  nextTopBarState,
  resolveNativeHeaderVisuals,
  revealNativeHeader,
  revealNativeHeaderMotion,
  revealTopBar,
  settleNativeHeaderMotion,
  stepNativeHeaderMotion,
  type NativeHeaderMotionState,
  type NativeHeaderScrollFrameInput,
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

describe("native UI-thread header motion sequences (F1–F4)", () => {
  const IOS_BAR = 44;
  const IOS_TOP_INSET = 47;
  const BASE: Omit<NativeHeaderScrollFrameInput, "rawScrollY"> = {
    topContentInset: 0,
    maxScrollY: 1600,
    barHeight: IOS_BAR,
    topInset: IOS_TOP_INSET,
    pinnedBackdrop: false,
    reducedMotion: false,
    minDelta: 4,
  };

  /**
   * Simulates UI-thread scroll frames, keeping live `translateY` and
   * `backdropOpacity` values the same way the worklet does (snapping on
   * non-animated transitions, stepping through intermediate frames on animated
   * ones).
   */
  function simulateSequence(
    rawOffsets: number[],
    overrides: Partial<Omit<NativeHeaderScrollFrameInput, "rawScrollY">> = {},
    start?: NativeHeaderMotionState,
  ) {
    const config = { ...BASE, ...overrides };
    let state = start ?? createInitialNativeHeaderMotion(config.pinnedBackdrop);
    let liveTranslateY = state.targetTranslateY;
    let liveBackdrop = state.targetBackdropOpacity;
    const frames: Array<{
      rawScrollY: number;
      state: NativeHeaderMotionState;
      visuals: ReturnType<typeof resolveNativeHeaderVisuals>;
    }> = [];

    let animatingTranslateY = false;
    let animatingBackdrop = false;

    for (const rawScrollY of rawOffsets) {
      const prevTargetY = state.targetTranslateY;
      const prevTargetBackdrop = state.targetBackdropOpacity;
      state = stepNativeHeaderMotion(state, { ...config, rawScrollY });

      if (!state.animateTranslateY) {
        if (state.targetTranslateY !== prevTargetY || state.phase === "pinned") {
          liveTranslateY = state.targetTranslateY;
          animatingTranslateY = false;
        }
      } else if (state.targetTranslateY !== prevTargetY) {
        animatingTranslateY = true;
      }

      if (animatingTranslateY) {
        liveTranslateY = liveTranslateY + (state.targetTranslateY - liveTranslateY) * 0.25;
        if (Math.abs(state.targetTranslateY - liveTranslateY) < 0.5) {
          liveTranslateY = state.targetTranslateY;
          animatingTranslateY = false;
        }
      }

      if (!state.animateBackdrop) {
        if (state.targetBackdropOpacity === 1 || state.targetBackdropOpacity !== prevTargetBackdrop) {
          liveBackdrop = state.targetBackdropOpacity;
          animatingBackdrop = false;
        }
      } else if (state.targetBackdropOpacity !== prevTargetBackdrop) {
        animatingBackdrop = true;
      }

      if (animatingBackdrop) {
        liveBackdrop = liveBackdrop + (state.targetBackdropOpacity - liveBackdrop) * 0.25;
        if (Math.abs(state.targetBackdropOpacity - liveBackdrop) < 0.02) {
          liveBackdrop = state.targetBackdropOpacity;
          animatingBackdrop = false;
        }
      }

      const visuals = resolveNativeHeaderVisuals({
        translateY: liveTranslateY,
        backdropOpacity: liveBackdrop,
        scrollY: state.scrollY,
        hidden: state.hidden,
        barHeight: config.barHeight,
        topInset: config.topInset,
        pinnedBackdrop: config.pinnedBackdrop,
        reducedMotion: config.reducedMotion,
      });

      frames.push({ rawScrollY, state, visuals });
    }
    return frames;
  }

  /**
   * F2 invariant: on every frame where page content has moved up toward or into
   * the header (`clampedY > 1`), either the header has moved away 1:1 with the
   * content (`translateY <= -clampedY` or `wrapperOpacity === 0`), OR its
   * backdrop behind the controls is already >= 90% strength.
   */
  function assertF2OnEveryFrame(frames: ReturnType<typeof simulateSequence>) {
    for (const { state, visuals } of frames) {
      if (state.clampedY <= 1) continue;
      const movedAwayWithContent =
        visuals.wrapperOpacity === 0 || visuals.translateY <= -state.clampedY;
      const backedAt90Pct = visuals.effectiveBackdropOpacity >= 0.9;
      expect(movedAwayWithContent || backedAt90Pct).toBe(true);
    }
  }

  it("F2: slow drag from top moves header 1:1 with content with zero unbacked overlap", () => {
    const offsets = [0, 2, 4, 8, 12, 16, 20, 28, 36, 43, 44, 60, 120];
    const frames = simulateSequence(offsets);

    // At rest at top: completely transparent, no veil, no offset.
    expect(frames[0].visuals).toMatchObject({
      translateY: 0,
      wrapperOpacity: 1,
      backdropOpacity: 0,
      statusBarVeilOpacity: 0,
    });

    // While scrolling down 0..43 pt: header tracks -y 1:1, no flashing backdrop.
    expect(frames[4].visuals.translateY).toBe(-12);
    expect(frames[4].visuals.backdropOpacity).toBe(0);
    expect(frames[5].visuals.statusBarVeilOpacity).toBe(1); // veiled by NATIVE_HEADER_VEIL_RAMP (16 pt)

    // At y = 44 (barHeight): hidden with backdrop pre-armed at 1.0 and status-bar veil at 1.0.
    const atBar = frames.find((f) => f.rawScrollY === 44)!;
    expect(atBar.state.hidden).toBe(true);
    expect(atBar.visuals.wrapperOpacity).toBe(0);
    expect(atBar.visuals.statusBarVeilOpacity).toBe(1);
    expect(atBar.state.targetBackdropOpacity).toBe(1);

    assertF2OnEveryFrame(frames);
  });

  it("F2: accounts for iOS automatic top content inset (-insets.top at rest) so Explore never lags", () => {
    // On iPhone 13 Pro with contentInsetAdjustmentBehavior="automatic",
    // resting contentOffset.y is -47. Scrolling down 17 pt gives rawScrollY = -30.
    const offsets = [-47, -45, -39, -30, -14, -3, 0, 20, 100];
    const frames = simulateSequence(offsets, { topContentInset: IOS_TOP_INSET });

    // At rest (-47): normalized scrollY = 0, transparent.
    expect(frames[0].state.clampedY).toBe(0);
    expect(frames[0].visuals.translateY).toBe(0);
    expect(frames[0].visuals.backdropOpacity).toBe(0);

    // After 17 pt scroll (rawScrollY = -30, STILL negative!): header has ALREADY moved -17 pt!
    const after17 = frames[3];
    expect(after17.state.clampedY).toBe(17);
    expect(after17.visuals.translateY).toBe(-17);
    expect(after17.visuals.statusBarVeilOpacity).toBe(1);

    // After 44 pt scroll (rawScrollY = -3): already latched hidden!
    const after44 = frames[5];
    expect(after44.state.clampedY).toBe(44);
    expect(after44.state.hidden).toBe(true);
    expect(after44.visuals.wrapperOpacity).toBe(0);

    assertF2OnEveryFrame(frames);
  });

  it("F2: fast flick at 120 Hz (17 pt/frame) and 60 Hz (33 pt/frame) has zero frames of unbacked overlap", () => {
    // 2,000 pt/s at 120 Hz ≈ 17 pt/frame
    const flick120 = simulateSequence([0, 17, 34, 51, 68, 85, 102, 200]);
    expect(flick120[1].visuals.translateY).toBe(-17);
    expect(flick120[2].visuals.translateY).toBe(-34);
    expect(flick120[3].state.hidden).toBe(true);
    expect(flick120[3].visuals.wrapperOpacity).toBe(0);
    assertF2OnEveryFrame(flick120);

    // 2,000 pt/s at 60 Hz ≈ 33 pt/frame (with iOS automatic top inset)
    const flick60Auto = simulateSequence(
      [-47, -14, 19, 52, 85, 150],
      { topContentInset: IOS_TOP_INSET },
    );
    expect(flick60Auto[1].visuals.translateY).toBe(-33);
    expect(flick60Auto[2].state.hidden).toBe(true);
    expect(flick60Auto[2].visuals.wrapperOpacity).toBe(0);
    assertF2OnEveryFrame(flick60Auto);
  });

  it("F3: on reveal, backdrop is already at 100% strength on the very first visible frame and every slide frame after", () => {
    // Hide first (scroll down to 400).
    const hideFrames = simulateSequence([0, 33, 66, 200, 400]);
    const hiddenState = hideFrames[hideFrames.length - 1].state;
    expect(hiddenState.phase).toBe("hidden");
    expect(hiddenState.targetBackdropOpacity).toBe(1);

    // Small scroll up (400 -> 392, delta = -8 <= -4) triggers reveal.
    const revealState = stepNativeHeaderMotion(hiddenState, { ...BASE, rawScrollY: 392 });
    expect(revealState.phase).toBe("revealed");
    expect(revealState.hidden).toBe(false);
    expect(revealState.targetTranslateY).toBe(0);
    expect(revealState.animateTranslateY).toBe(true);
    // Critical for F3: backdrop is NOT faded in from 0; it is already 1 with animateBackdrop = false.
    expect(revealState.targetBackdropOpacity).toBe(1);
    expect(revealState.animateBackdrop).toBe(false);

    // Sample every intermediate translateY during the slide-in from -44 to 0:
    // on EVERY frame where any pixel of the header is visible, effectiveBackdropOpacity === 1.
    for (const slideY of [-44, -43, -36, -24, -12, -4, 0]) {
      const visuals = resolveNativeHeaderVisuals({
        translateY: slideY,
        backdropOpacity: revealState.targetBackdropOpacity,
        scrollY: 392,
        hidden: revealState.hidden,
        barHeight: IOS_BAR,
        topInset: IOS_TOP_INSET,
      });
      if (visuals.wrapperOpacity > 0) {
        expect(visuals.backdropOpacity).toBe(1);
        expect(visuals.effectiveBackdropOpacity).toBe(1);
      }
      // Status-bar veil stays active while header is still tucked behind the status bar
      // and clears to 0 once settled at translateY = 0.
      if (slideY <= -NATIVE_HEADER_VEIL_RAMP) {
        expect(visuals.statusBarVeilOpacity).toBe(1);
      }
      if (slideY === 0) {
        expect(visuals.statusBarVeilOpacity).toBe(0);
      }
    }
  });

  it("F3: returning to the top from a revealed header fades the backdrop back to transparent", () => {
    const seq = simulateSequence([0, 60, 300, 260, 120, 20, 0]);
    const at20 = seq[5];
    expect(at20.state.phase).toBe("revealed");
    expect(at20.state.targetBackdropOpacity).toBe(1);

    const atTop = seq[6];
    expect(atTop.state.phase).toBe("top");
    expect(atTop.state.hidden).toBe(false);
    expect(atTop.state.targetBackdropOpacity).toBe(0);
    expect(atTop.state.animateBackdrop).toBe(true);
    expect(atTop.state.targetTranslateY).toBe(0);

    // Once fade settles at rest (backdropOpacity = 0), no fill and no veil.
    const settled = resolveNativeHeaderVisuals({
      translateY: 0,
      backdropOpacity: 0,
      scrollY: 0,
      hidden: false,
      barHeight: IOS_BAR,
      topInset: IOS_TOP_INSET,
    });
    expect(settled).toMatchObject({
      translateY: 0,
      wrapperOpacity: 1,
      backdropOpacity: 0,
      statusBarVeilOpacity: 0,
      effectiveBackdropOpacity: 0,
    });
  });

  it("F4: pulling past the top keeps header steady and transparent while counter-translating the glow 1:1", () => {
    // Both non-automatic (Form: 0 -> -200) and automatic inset (Explore: -47 -> -247).
    const pullNoAuto = simulateSequence([0, -16, -50, -160, -250]);
    for (const { rawScrollY, state, visuals } of pullNoAuto) {
      expect(state.hidden).toBe(false);
      expect(visuals.translateY).toBe(0);
      expect(visuals.backdropOpacity).toBe(0);
      expect(visuals.statusBarVeilOpacity).toBe(0);
      expect(visuals.glowOverscrollTranslateY).toBe(rawScrollY);
      // Net glow displacement in screen coords: ScrollView shifts down by (-rawScrollY),
      // glow shifts up by glowOverscrollTranslateY === rawScrollY -> exact 0 net shift.
      expect(-rawScrollY + visuals.glowOverscrollTranslateY).toBe(0);
    }

    const pullAuto = simulateSequence([-47, -63, -97, -207, -297], { topContentInset: IOS_TOP_INSET });
    for (const { rawScrollY, state, visuals } of pullAuto) {
      const pullDistance = -(rawScrollY + IOS_TOP_INSET);
      expect(state.hidden).toBe(false);
      expect(visuals.translateY).toBe(0);
      expect(visuals.backdropOpacity).toBe(0);
      expect(visuals.statusBarVeilOpacity).toBe(0);
      expect(visuals.glowOverscrollTranslateY).toBe(-pullDistance);
      expect(pullDistance + visuals.glowOverscrollTranslateY).toBe(0);
    }

    expect(glowOverscrollTranslateY(25)).toBe(0);
    expect(glowOverscrollTranslateY(0)).toBe(0);
    expect(glowOverscrollTranslateY(-180)).toBe(-180);
  });

  it("F1: inverted list / pinned backdrop keeps full backdrop at rest and never auto-hides", () => {
    const frames = simulateSequence([0, 40, 200, 500, 250, 0, -30], { pinnedBackdrop: true });
    for (const { state, visuals } of frames) {
      expect(state.phase).toBe("pinned");
      expect(state.hidden).toBe(false);
      expect(visuals.translateY).toBe(0);
      expect(visuals.wrapperOpacity).toBe(1);
      expect(visuals.backdropOpacity).toBe(1);
      expect(visuals.effectiveBackdropOpacity).toBe(1);
      expect(visuals.statusBarVeilOpacity).toBe(0);
    }
  });

  it("settles a mid-top drag cleanly so the header is never left half-tucked", () => {
    const midSmall = stepNativeHeaderMotion(createInitialNativeHeaderMotion(), {
      ...BASE,
      rawScrollY: 16,
    });
    expect(midSmall.phase).toBe("top");
    expect(midSmall.targetTranslateY).toBe(-16);

    const settledRevealed = settleNativeHeaderMotion(midSmall, {
      maxScrollY: 1600,
      barHeight: IOS_BAR,
    });
    expect(settledRevealed.phase).toBe("revealed");
    expect(settledRevealed.targetTranslateY).toBe(0);
    expect(settledRevealed.targetBackdropOpacity).toBe(1);
    expect(settledRevealed.animateBackdrop).toBe(false);

    const midDeep = stepNativeHeaderMotion(createInitialNativeHeaderMotion(), {
      ...BASE,
      rawScrollY: 30,
    });
    const settledHidden = settleNativeHeaderMotion(midDeep, {
      maxScrollY: 1600,
      barHeight: IOS_BAR,
    });
    expect(settledHidden.phase).toBe("hidden");
    expect(settledHidden.hidden).toBe(true);
    expect(settledHidden.targetTranslateY).toBe(-IOS_BAR);
    expect(settledHidden.targetBackdropOpacity).toBe(1);
  });

  it("honours Reduce Motion with no slide, zero stuck states, and F2/F3 still holding", () => {
    const frames = simulateSequence([0, 4, 20, 44, 240, 200, 0], { reducedMotion: true });
    for (const { visuals } of frames) {
      expect(visuals.translateY).toBe(0);
    }
    // At rest: transparent.
    expect(frames[0].visuals).toMatchObject({ wrapperOpacity: 1, backdropOpacity: 0, statusBarVeilOpacity: 0 });
    // First moved frame (y = 4): immediate backdrop = 1 with no slide.
    expect(frames[1].visuals).toMatchObject({ wrapperOpacity: 1, backdropOpacity: 1, effectiveBackdropOpacity: 1 });
    // Past barHeight (y = 44, 240): hidden via opacity, status-bar veil = 1.
    expect(frames[3].visuals).toMatchObject({ wrapperOpacity: 0, statusBarVeilOpacity: 1 });
    expect(frames[4].visuals).toMatchObject({ wrapperOpacity: 0, statusBarVeilOpacity: 1 });
    // Scroll up (y = 200): revealed immediately with full backdrop, veil = 0.
    expect(frames[5].visuals).toMatchObject({ wrapperOpacity: 1, backdropOpacity: 1, statusBarVeilOpacity: 0 });
    // Return to top (y = 0): transparent again.
    expect(frames[6].visuals).toMatchObject({ wrapperOpacity: 1, backdropOpacity: 0, statusBarVeilOpacity: 0 });
    assertF2OnEveryFrame(frames);
  });

  it("revealNativeHeaderMotion restores scrolled tabs with backdrop and top tabs transparent", () => {
    expect(revealNativeHeaderMotion(0, 1600)).toMatchObject({
      phase: "top",
      hidden: false,
      targetTranslateY: 0,
      targetBackdropOpacity: 0,
    });
    expect(revealNativeHeaderMotion(420, 1600)).toMatchObject({
      phase: "revealed",
      hidden: false,
      targetTranslateY: 0,
      targetBackdropOpacity: 1,
    });
    expect(revealNativeHeaderMotion(0, 0, { pinnedBackdrop: true })).toMatchObject({
      phase: "pinned",
      hidden: false,
      targetTranslateY: 0,
      targetBackdropOpacity: 1,
    });
  });

  it("handles a fast flick down then immediately back up to top with no stuck state and F2/F3 holding", () => {
    const offsets = [-47, -14, 19, 120, 260, 180, 70, 5, -47, -70, -47];
    const frames = simulateSequence(offsets, { topContentInset: IOS_TOP_INSET });

    assertF2OnEveryFrame(frames);
    // Mid-flick up (y = 180 -> normalized 227): revealed with backdrop = 1 immediately.
    const revealFrame = frames[5];
    expect(revealFrame.state.phase).toBe("revealed");
    expect(revealFrame.state.hidden).toBe(false);
    expect(revealFrame.visuals.effectiveBackdropOpacity).toBe(1);

    // Ends back at rest (-47 -> normalized 0): top, transparent target, and once slide settles veil = 0.
    const finalFrame = frames[frames.length - 1];
    expect(finalFrame.state.phase).toBe("top");
    expect(finalFrame.state.hidden).toBe(false);
    expect(finalFrame.state.targetTranslateY).toBe(0);
    expect(finalFrame.state.targetBackdropOpacity).toBe(0);
    const settled = resolveNativeHeaderVisuals({
      translateY: finalFrame.state.targetTranslateY,
      backdropOpacity: finalFrame.state.targetBackdropOpacity,
      scrollY: finalFrame.state.scrollY,
      hidden: finalFrame.state.hidden,
      barHeight: IOS_BAR,
      topInset: IOS_TOP_INSET,
    });
    expect(settled.statusBarVeilOpacity).toBe(0);
    expect(settled.backdropOpacity).toBe(0);
  });

  it("keeps the header steady and transparent on a non-scrollable short page (maxScrollY = 0)", () => {
    const frames = simulateSequence([0, -24, 0, 18, 0], { maxScrollY: 0 });
    for (const { state, visuals } of frames) {
      expect(state.phase).toBe("top");
      expect(state.hidden).toBe(false);
      expect(visuals.translateY).toBe(0);
      expect(visuals.backdropOpacity).toBe(0);
      expect(visuals.statusBarVeilOpacity).toBe(0);
    }
  });

  describe("at the end of the content", () => {
    // A tab page: 800 pt of content past the first screen, then whatever the
    // platform leaves below it for its tab bar and home indicator.
    const CONTENT_END = 800;
    const walk = (bottomTravel: number, offsets: number[]) =>
      simulateSequence(offsets, { contentEndY: CONTENT_END, maxScrollY: CONTENT_END + bottomTravel }).map(
        ({ state }) => state.hidden,
      );

    it.each([0, 34, 83, 132])("holds a hidden header through the pull past the end and the bounce (%i pt below)", (below) => {
      const rest = CONTENT_END + below;
      const hidden = walk(below, [0, 300, 780, CONTENT_END, rest, rest + 60, rest + 90, rest + 30, rest + 4, rest]);
      expect(hidden).toEqual([false, ...Array(9).fill(true)]);
    });

    it.each([34, 83, 132])("holds a shown header through the same pull (%i pt below)", (below) => {
      // A tab returned to at its end: shown, and the reader keeps pulling down.
      let state = revealNativeHeaderMotion(CONTENT_END + below);
      for (const rawScrollY of [below - 10, below + 90, below + 20, below].map((y) => CONTENT_END + y)) {
        state = stepNativeHeaderMotion(state, {
          ...BASE,
          rawScrollY,
          contentEndY: CONTENT_END,
          maxScrollY: CONTENT_END + below,
        });
        expect(state.hidden).toBe(false);
      }
    });

    it("brings the header back once the reader scrolls up out of the end", () => {
      expect(walk(83, [0, 300, 883, 830, 801, 780])).toEqual([false, true, true, true, true, false]);
    });

    it.each([-13, 0, 20])("hides it on a page whose end is in view from the start (end at %i)", (contentEndY) => {
      // Only the space below the content scrolls, but the top of the page still goes under the header.
      const frames = simulateSequence([0, 20, 44, 70, 110, 80, 70, 30, 0], { contentEndY, maxScrollY: 70 });
      expect(frames.map(({ state }) => state.hidden)).toEqual([
        false, false, true, true, true, true, true, false, false,
      ]);
      assertF2OnEveryFrame(frames);
    });
  });

  it("applies Android 56 pt barHeight cleanly across scroll down, reveal, and return to top", () => {
    const frames = simulateSequence([0, 20, 55, 56, 200, 180, 0], {
      barHeight: 56,
      topInset: 28,
      topContentInset: 0,
    });
    expect(frames[1].visuals.translateY).toBe(-20);
    expect(frames[2].visuals.translateY).toBe(-55);
    expect(frames[2].state.hidden).toBe(false);
    expect(frames[3].state.hidden).toBe(true);
    expect(frames[3].visuals.wrapperOpacity).toBe(0);
    expect(frames[5].state.phase).toBe("revealed");
    expect(frames[5].visuals.effectiveBackdropOpacity).toBe(1);
    expect(frames[6].state.phase).toBe("top");
    expect(frames[6].state.targetBackdropOpacity).toBe(0);
    assertF2OnEveryFrame(frames);
  });
});
