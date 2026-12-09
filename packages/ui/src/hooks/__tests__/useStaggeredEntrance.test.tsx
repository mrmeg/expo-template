/**
 * useStaggeredEntrance hook tests
 *
 * Tests entrance animation hook returns valid animated styles
 * for each animation type, and that a view first rendered on the server or in
 * the hydration pass starts and stays at its final state (issue #224) while
 * views mounted in a live tree (native, or web after hydration) animate in.
 */

import React from "react";
import { renderToString } from "react-dom/server";
import { Animated } from "react-native";
import { renderHook } from "@testing-library/react-native";
import { useStaggeredEntrance } from "../useStaggeredEntrance";

// `null` runs the real `useHydrated`; a boolean overrides it for the
// hydration-pass test. The real hook is always called, so an override never
// changes the hook order.
const mockHydrated: { value: boolean | null } = { value: null };
jest.mock("../useHydrated", () => {
  const actual = jest.requireActual("../useHydrated");
  return {
    useHydrated: () => {
      const real = actual.useHydrated();
      return mockHydrated.value ?? real;
    },
  };
});

type EntranceStyle = ReturnType<typeof useStaggeredEntrance>;

function read(value: unknown): number {
  return (value as { __getValue: () => number }).__getValue();
}

function readTranslateY(style: EntranceStyle): number {
  const transform = (style as { transform?: Array<{ translateY?: unknown }> }).transform;
  return read(transform?.[0]?.translateY);
}

afterEach(() => {
  mockHydrated.value = null;
});

describe("useStaggeredEntrance", () => {
  it("returns an animated style object for fade type", async () => {
    const { result } = await renderHook(() =>
      useStaggeredEntrance({ type: "fade" })
    );

    expect(result.current).toBeDefined();
    expect(typeof result.current).toBe("object");
  });

  it("returns opacity for fade type", async () => {
    const { result } = await renderHook(() =>
      useStaggeredEntrance({ type: "fade" })
    );

    // The hook returns a React Native Animated style object.
    expect(result.current).toHaveProperty("opacity");
  });

  it("returns opacity and transform for fadeSlideUp type", async () => {
    const { result } = await renderHook(() =>
      useStaggeredEntrance({ type: "fadeSlideUp" })
    );

    expect(result.current).toHaveProperty("opacity");
    expect(result.current).toHaveProperty("transform");
  });

  it("returns opacity and transform for fadeSlideDown type", async () => {
    const { result } = await renderHook(() =>
      useStaggeredEntrance({ type: "fadeSlideDown" })
    );

    expect(result.current).toHaveProperty("opacity");
    expect(result.current).toHaveProperty("transform");
  });

  it("returns opacity and transform for scale type", async () => {
    const { result } = await renderHook(() =>
      useStaggeredEntrance({ type: "scale" })
    );

    expect(result.current).toHaveProperty("opacity");
    expect(result.current).toHaveProperty("transform");
  });

  it("defaults to a plain fade: opacity only, no slide or scale", async () => {
    const { result } = await renderHook(() => useStaggeredEntrance());

    expect(result.current).toHaveProperty("opacity");
    expect(result.current).not.toHaveProperty("transform");
  });

  it("starts the default entrance invisible and fades it in without a translate", async () => {
    const timing = jest.spyOn(Animated, "timing");
    const firstRender: number[] = [];

    const { result } = await renderHook(() => {
      const style = useStaggeredEntrance();
      if (firstRender.length === 0) firstRender.push(read(style.opacity));
      return style;
    });

    expect(firstRender).toEqual([0]);
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing).toHaveBeenCalledWith(result.current.opacity, expect.objectContaining({ toValue: 1 }));
  });

  it("still slides when fadeSlideUp is asked for", async () => {
    const { result } = await renderHook(() => useStaggeredEntrance({ type: "fadeSlideUp" }));

    expect(readTranslateY(result.current)).toBe(8);
  });
});

describe("useStaggeredEntrance and hydration", () => {
  it("animates in from its start state in a live tree (native, or web after hydration)", async () => {
    const timing = jest.spyOn(Animated, "timing");
    const firstRender: Array<{ opacity: number; translateY: number }> = [];

    const { result } = await renderHook(() => {
      const style = useStaggeredEntrance({ type: "fadeSlideUp" });
      if (firstRender.length === 0) {
        firstRender.push({ opacity: read(style.opacity), translateY: readTranslateY(style) });
      }
      return style;
    });

    expect(firstRender[0]).toEqual({ opacity: 0, translateY: 8 });
    expect(timing).toHaveBeenCalledWith(result.current.opacity, expect.objectContaining({ toValue: 1 }));
  });

  it("renders the final state on the server, so the markup is not hidden", () => {
    const rendered: Array<{ opacity: number; translateY: number }> = [];
    function Probe() {
      const style = useStaggeredEntrance({ type: "fadeSlideUp" });
      rendered.push({ opacity: read(style.opacity), translateY: readTranslateY(style) });
      return null;
    }

    renderToString(<Probe />);

    expect(rendered).toEqual([{ opacity: 1, translateY: 0 }]);
  });

  it("stays at the final state through the hydration pass and after it, without animating", async () => {
    const timing = jest.spyOn(Animated, "timing");
    const spring = jest.spyOn(Animated, "spring");
    mockHydrated.value = false;

    const { result, rerender } = await renderHook(
      ({ type }: { type: "fadeSlideUp" | "scale" }) => useStaggeredEntrance({ type }),
      { initialProps: { type: "fadeSlideUp" as const } },
    );
    expect(read(result.current.opacity)).toBe(1);
    expect(readTranslateY(result.current)).toBe(0);

    // Hydration finishes: the tree is live, but this view was in the server markup.
    mockHydrated.value = true;
    await rerender({ type: "fadeSlideUp" });
    expect(read(result.current.opacity)).toBe(1);
    expect(readTranslateY(result.current)).toBe(0);

    // A later prop change re-runs the effect; it still does not animate.
    await rerender({ type: "scale" });
    expect(read(result.current.opacity)).toBe(1);

    expect(timing).not.toHaveBeenCalled();
    expect(spring).not.toHaveBeenCalled();
  });
});
