/**
 * Native `useCollapse` height tracking tests.
 *
 * Exercises the Reanimated worklet directly with a controllable mock so we can
 * verify both:
 *   - late layout growth while an initially-open section is still `inFlow`
 *     (e.g. an Android Compose TextInput sizing itself a frame after mount),
 *   - dynamic growth and shrink while settled open (e.g. a validation error
 *     line appearing and clearing under a field), without re-running `withTiming`,
 *   - closed (`keepMounted`) sections staying clipped at height 0,
 *   - closing while still `inFlow` switching out of flow immediately.
 */
import { act, renderHook } from "@testing-library/react-native";
import type { LayoutChangeEvent } from "react-native";

const mockWithTiming = jest.fn(
  (target: number, _config?: unknown, done?: (finished: boolean) => void) => {
    if (done) done(true);
    return target;
  },
);

jest.mock("react-native-reanimated", () => {
  const { useRef } = require("react");
  return {
    __esModule: true,
    default: { View: require("react-native").View },
    Easing: { bezier: () => (t: number) => t },
    runOnJS: (fn: unknown) => fn,
    useAnimatedStyle: (fn: () => Record<string, unknown>) => {
      const ref = useRef(null);
      if (!ref.current) {
        ref.current = { evaluate: fn };
      } else {
        ref.current.evaluate = fn;
      }
      return { __animated: ref.current };
    },
    useSharedValue: (initial: number) => {
      const ref = useRef(null);
      if (!ref.current) {
        const shared = {
          value: initial,
          get: () => shared.value,
          set: (next: number) => {
            shared.value = next;
          },
        };
        ref.current = shared;
      }
      return ref.current;
    },
    withTiming: (target: number, config?: unknown, done?: (finished: boolean) => void) =>
      mockWithTiming(target, config, done),
  };
});

import { useCollapse } from "../useCollapse.native";

type AnimatedClipHandle = { __animated: { evaluate: () => Record<string, unknown> } };

function evaluateClipStyle(clipStyle: ReturnType<typeof useCollapse>["clipStyle"]): Record<string, unknown> {
  if (!Array.isArray(clipStyle)) {
    throw new Error("Expected native clipStyle tuple");
  }
  const animated = clipStyle[1] as unknown as AnimatedClipHandle;
  return animated.__animated.evaluate();
}

function layoutEvent(height: number): LayoutChangeEvent {
  return { nativeEvent: { layout: { x: 0, y: 0, width: 320, height } } } as LayoutChangeEvent;
}

describe("useCollapse (native)", () => {
  let nextRafId = 1;
  let rafQueue: Map<number, FrameRequestCallback>;
  let originalRaf: typeof global.requestAnimationFrame;
  let originalCancelRaf: typeof global.cancelAnimationFrame;

  const flushFrame = () => {
    const callbacks = Array.from(rafQueue.entries());
    rafQueue.clear();
    for (const [, cb] of callbacks) {
      cb(16);
    }
  };

  beforeEach(() => {
    mockWithTiming.mockClear();
    rafQueue = new Map();
    nextRafId = 1;
    originalRaf = global.requestAnimationFrame;
    originalCancelRaf = global.cancelAnimationFrame;
    global.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    }) as typeof global.requestAnimationFrame;
    global.cancelAnimationFrame = ((id: number) => {
      rafQueue.delete(id);
    }) as typeof global.cancelAnimationFrame;
  });

  afterEach(() => {
    global.requestAnimationFrame = originalRaf;
    global.cancelAnimationFrame = originalCancelRaf;
  });

  it("tracks a taller layout arriving a frame after mount while still in flow, without re-animating", async () => {
    const { result } = await renderHook(() => useCollapse(true, 200));

    // Starts open in flow with unconstrained clip height until measured.
    expect(result.current.contentStyle).toBeNull();
    expect(evaluateClipStyle(result.current.clipStyle)).toEqual({});
    mockWithTiming.mockClear();

    // Frame 1: initial layout before an Android Compose TextInput measures its height.
    await act(() => {
      result.current.onContentLayout(layoutEvent(80));
    });
    expect(evaluateClipStyle(result.current.clipStyle)).toEqual({ height: 80 });
    expect(result.current.contentStyle).toBeNull();

    // Frame 2 (still in flow before the 2-rAF switch): Compose field reports its height.
    await act(() => {
      result.current.onContentLayout(layoutEvent(164));
    });
    expect(evaluateClipStyle(result.current.clipStyle)).toEqual({ height: 164 });
    expect(mockWithTiming).not.toHaveBeenCalled();

    // Two frames later, content moves out of flow at the updated height without re-animating.
    await act(() => {
      flushFrame();
      flushFrame();
    });
    expect(result.current.contentStyle).toMatchObject({ position: "absolute", top: 0, left: 0, right: 0 });
    expect(evaluateClipStyle(result.current.clipStyle)).toEqual({ height: 164 });
    expect(mockWithTiming).not.toHaveBeenCalled();
  });

  it("follows content growing and shrinking while settled open (e.g. an error line appearing and clearing)", async () => {
    const { result } = await renderHook(() => useCollapse(true, 200));

    await act(() => {
      result.current.onContentLayout(layoutEvent(120));
      flushFrame();
      flushFrame();
    });
    expect(result.current.contentStyle).toMatchObject({ position: "absolute" });
    mockWithTiming.mockClear();

    // Validation error appears below a field.
    await act(() => {
      result.current.onContentLayout(layoutEvent(152));
    });
    expect(evaluateClipStyle(result.current.clipStyle)).toEqual({ height: 152 });
    expect(mockWithTiming).not.toHaveBeenCalled();

    // Validation error clears.
    await act(() => {
      result.current.onContentLayout(layoutEvent(120));
    });
    expect(evaluateClipStyle(result.current.clipStyle)).toEqual({ height: 120 });
    expect(mockWithTiming).not.toHaveBeenCalled();
  });

  it("keeps a closed keepMounted section at height 0 when its content resizes", async () => {
    const { result, rerender } = await renderHook(
      ({ open }: { open: boolean }) => useCollapse(open, 200, { keepMounted: true }),
      { initialProps: { open: false } },
    );

    expect(result.current.mounted).toBe(true);
    expect(evaluateClipStyle(result.current.clipStyle)).toEqual({ height: 0 });

    await act(() => {
      result.current.onContentLayout(layoutEvent(120));
      result.current.onContentLayout(layoutEvent(200));
    });
    expect(evaluateClipStyle(result.current.clipStyle)).toEqual({ height: 0 });

    // Opening later immediately uses the latest measured height.
    await rerender({ open: true });
    expect(evaluateClipStyle(result.current.clipStyle)).toEqual({ height: 200 });
  });

  it("switches out of flow immediately and cancels pending rAFs if closed before the 2-frame settle", async () => {
    const { result, rerender } = await renderHook(
      ({ open }: { open: boolean }) => useCollapse(open, 200, { keepMounted: true }),
      { initialProps: { open: true } },
    );

    await act(() => {
      result.current.onContentLayout(layoutEvent(120));
    });
    expect(result.current.contentStyle).toBeNull();
    expect(rafQueue.size).toBe(1);

    await rerender({ open: false });
    expect(result.current.contentStyle).toMatchObject({ position: "absolute" });
    expect(rafQueue.size).toBe(0);
    expect(evaluateClipStyle(result.current.clipStyle)).toEqual({ height: 0 });
  });
});
