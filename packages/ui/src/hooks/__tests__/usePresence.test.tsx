/**
 * usePresence: keeps a subtree mounted until its exit transition reports it
 * has ended, with a timer at `exitMs + 100` ms as the fallback. Fake timers
 * drive both the two enter frames and the fallback.
 */
import { act, renderHook } from "@testing-library/react-native";
import { usePresence } from "../usePresence";

const EXIT_MS = 150;

async function renderPresence(present: boolean, exitMs = EXIT_MS) {
  return renderHook(
    ({ present: isPresent, exitMs: ms }: { present: boolean; exitMs: number }) => usePresence(isPresent, ms),
    { initialProps: { present, exitMs } },
  );
}

/** Two animation frames, so a mount's start state has been on screen. */
async function advanceFrames() {
  await act(async () => {
    jest.advanceTimersByTime(50);
  });
}

describe("usePresence", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("starts mounted and shown when present on the first render", async () => {
    const { result } = await renderPresence(true);

    expect(result.current.mounted).toBe(true);
    expect(result.current.shown).toBe(true);
  });

  it("starts unmounted when absent on the first render", async () => {
    const { result } = await renderPresence(false);

    expect(result.current.mounted).toBe(false);
    expect(result.current.shown).toBe(false);
  });

  it("mounts hidden, then shows after the enter frames", async () => {
    const { result, rerender } = await renderPresence(false);

    await rerender({ present: true, exitMs: EXIT_MS });
    expect(result.current.mounted).toBe(true);
    expect(result.current.shown).toBe(false);

    await advanceFrames();
    expect(result.current.mounted).toBe(true);
    expect(result.current.shown).toBe(true);
  });

  it("stays mounted after `present` turns false until onTransitionEnd", async () => {
    const { result, rerender } = await renderPresence(true);

    await rerender({ present: false, exitMs: EXIT_MS });
    expect(result.current.mounted).toBe(true);
    expect(result.current.shown).toBe(false);

    await act(async () => {
      jest.advanceTimersByTime(EXIT_MS);
    });
    expect(result.current.mounted).toBe(true);

    await act(async () => {
      result.current.onTransitionEnd();
    });
    expect(result.current.mounted).toBe(false);
  });

  it("ignores a transition end while present (the enter finishing)", async () => {
    const { result, rerender } = await renderPresence(false);

    await rerender({ present: true, exitMs: EXIT_MS });
    await advanceFrames();
    await act(async () => {
      result.current.onTransitionEnd();
    });

    expect(result.current.mounted).toBe(true);
    expect(result.current.shown).toBe(true);
  });

  it("falls back on a timer at exitMs + 100 ms when no end event arrives", async () => {
    const { result, rerender } = await renderPresence(true);

    await rerender({ present: false, exitMs: EXIT_MS });
    await act(async () => {
      jest.advanceTimersByTime(EXIT_MS + 99);
    });
    expect(result.current.mounted).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current.mounted).toBe(false);
  });

  it("unmounts at once when exitMs is 0", async () => {
    const { result, rerender } = await renderPresence(true, 0);

    await rerender({ present: false, exitMs: 0 });

    expect(result.current.mounted).toBe(false);
    expect(result.current.shown).toBe(false);
  });

  it("unmounts at once when closed before it was ever shown, and reopens cleanly", async () => {
    const { result, rerender } = await renderPresence(false);

    // Closed inside the two enter frames: nothing was shown, so there is no
    // transition to wait for and no transition-end will ever arrive.
    await rerender({ present: true, exitMs: EXIT_MS });
    expect(result.current.shown).toBe(false);
    await rerender({ present: false, exitMs: EXIT_MS });
    expect(result.current.mounted).toBe(false);
    expect(result.current.shown).toBe(false);

    // No late enter frame shows it, and the fallback has nothing to do.
    await act(async () => {
      jest.advanceTimersByTime(EXIT_MS + 200);
    });
    expect(result.current.mounted).toBe(false);
    expect(result.current.shown).toBe(false);

    // The next open mounts hidden and shows after its frames.
    await rerender({ present: true, exitMs: EXIT_MS });
    expect(result.current.mounted).toBe(true);
    expect(result.current.shown).toBe(false);
    await advanceFrames();
    expect(result.current.shown).toBe(true);
  });

  /** Mount it, then advance in small steps until `shown` has just been committed. */
  async function openUntilShown() {
    const view = await renderPresence(false);
    await view.rerender({ present: true, exitMs: EXIT_MS });
    for (let step = 0; step < 25 && !view.result.current.shown; step++) {
      await act(async () => {
        jest.advanceTimersByTime(4);
      });
    }
    expect(view.result.current.shown).toBe(true);
    return view;
  }

  it("unmounts at once when closed in the frame `shown` was committed", async () => {
    const { result, rerender } = await openUntilShown();

    // The platform has not started the enter transition, so flipping back
    // runs none, and no end event would ever arrive.
    await rerender({ present: false, exitMs: EXIT_MS });
    expect(result.current.mounted).toBe(false);
    expect(result.current.shown).toBe(false);

    // The pending enter frame neither re-shows nor remounts it.
    await act(async () => {
      jest.advanceTimersByTime(EXIT_MS + 200);
    });
    expect(result.current.mounted).toBe(false);
    expect(result.current.shown).toBe(false);
  });

  it("unmounts at once when closed one frame after `shown` was committed", async () => {
    const { result, rerender } = await openUntilShown();
    // One frame: the enter transition has started, still at its start value.
    // (The test setup's frames are timers: the first is due now, and one
    // requested inside it 1 ms later.)
    await act(async () => {
      jest.advanceTimersByTime(0);
    });

    await rerender({ present: false, exitMs: EXIT_MS });
    expect(result.current.mounted).toBe(false);

    await act(async () => {
      jest.advanceTimersByTime(EXIT_MS + 200);
    });
    expect(result.current.mounted).toBe(false);
    expect(result.current.shown).toBe(false);
  });

  it("animates out when closed after the two frames following `shown`", async () => {
    const { result, rerender } = await openUntilShown();
    await act(async () => {
      jest.advanceTimersByTime(40);
    });

    await rerender({ present: false, exitMs: EXIT_MS });
    expect(result.current.mounted).toBe(true);
    expect(result.current.shown).toBe(false);

    await act(async () => {
      result.current.onTransitionEnd();
    });
    expect(result.current.mounted).toBe(false);
  });

  it("falls back on the timer when closed after the two frames following `shown` and no end event arrives", async () => {
    const { result, rerender } = await openUntilShown();
    await act(async () => {
      jest.advanceTimersByTime(40);
    });

    await rerender({ present: false, exitMs: EXIT_MS });
    await act(async () => {
      jest.advanceTimersByTime(EXIT_MS + 99);
    });
    expect(result.current.mounted).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current.mounted).toBe(false);
  });

  it("reopening during an exit cancels the unmount", async () => {
    const { result, rerender } = await renderPresence(true);

    await rerender({ present: false, exitMs: EXIT_MS });
    await act(async () => {
      jest.advanceTimersByTime(EXIT_MS / 2);
    });
    await rerender({ present: true, exitMs: EXIT_MS });

    // The fallback would have fired by now, and a late end event is ignored.
    await act(async () => {
      jest.advanceTimersByTime(EXIT_MS + 200);
    });
    await act(async () => {
      result.current.onTransitionEnd();
    });

    expect(result.current.mounted).toBe(true);
    expect(result.current.shown).toBe(true);
  });

  it("animates out again after a reopen during an exit has entered", async () => {
    const { result, rerender } = await renderPresence(true);

    await rerender({ present: false, exitMs: EXIT_MS });
    await rerender({ present: true, exitMs: EXIT_MS });
    // The enter frames, then the frame that starts the transition.
    await act(async () => {
      jest.advanceTimersByTime(50);
    });
    await act(async () => {
      jest.advanceTimersByTime(40);
    });

    await rerender({ present: false, exitMs: EXIT_MS });
    expect(result.current.mounted).toBe(true);
    await act(async () => {
      result.current.onTransitionEnd();
    });
    expect(result.current.mounted).toBe(false);
  });

  it("keeps onTransitionEnd stable across renders", async () => {
    const { result, rerender } = await renderPresence(true);
    const first = result.current.onTransitionEnd;

    await rerender({ present: false, exitMs: EXIT_MS });

    expect(result.current.onTransitionEnd).toBe(first);
  });
});
