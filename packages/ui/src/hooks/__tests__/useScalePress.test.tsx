import { act, renderHook } from "@testing-library/react-native";
import { Animated } from "react-native";
import { useScalePress } from "../useScalePress";
import { interaction } from "../../constants/interaction";

const mockReduceMotion = { value: false };
jest.mock("../useReduceMotion", () => ({
  useReducedMotion: () => mockReduceMotion.value,
}));

const mockImpactAsync = jest.fn();
jest.mock("expo-haptics", () => ({
  impactAsync: mockImpactAsync,
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
  NotificationFeedbackType: { Success: "success" },
}));

function readScale(scale: Animated.Value): number {
  return (scale as unknown as { __getValue: () => number }).__getValue();
}

function readOpacity(style: { opacity?: Animated.Value }): number | undefined {
  return style.opacity === undefined ? undefined : readScale(style.opacity);
}

describe("useScalePress", () => {
  beforeEach(() => {
    mockReduceMotion.value = false;
    mockImpactAsync.mockClear();
  });

  it("keeps the scale at 1 under reduce motion", async () => {
    mockReduceMotion.value = true;
    const { result } = await renderHook(() => useScalePress({ scaleTo: 0.9 }));
    await act(() => { result.current.pressHandlers.onPressIn(); });
    expect(readScale(result.current.scale)).toBe(1);
  });

  it("does not vibrate by default under the selection setting", async () => {
    const { result } = await renderHook(() => useScalePress());
    await act(() => { result.current.pressHandlers.onPressIn(); });
    expect(mockImpactAsync).not.toHaveBeenCalled();
  });

  it("haptic: true vibrates regardless of the setting", async () => {
    const { result } = await renderHook(() => useScalePress({ haptic: true }));
    await act(() => { result.current.pressHandlers.onPressIn(); });
    expect(mockImpactAsync).toHaveBeenCalledTimes(1);
  });

  describe("reducedMotionOpacity", () => {
    it("adds no opacity unless asked, so Button, Card and Item do not dim twice", async () => {
      mockReduceMotion.value = true;
      const { result } = await renderHook(() => useScalePress());
      expect(result.current.animatedStyle).not.toHaveProperty("opacity");
    });

    it("dims to the pressed opacity while pressed under reduce motion, and settles back", async () => {
      mockReduceMotion.value = true;
      const { result } = await renderHook(() => useScalePress({ reducedMotionOpacity: true }));
      expect(readOpacity(result.current.animatedStyle)).toBe(1);
      await act(() => { result.current.pressHandlers.onPressIn(); });
      expect(readOpacity(result.current.animatedStyle)).toBe(interaction.pressedOpacity);
      expect(readScale(result.current.scale)).toBe(1);
      await act(() => { result.current.pressHandlers.onPressOut(); });
      expect(readOpacity(result.current.animatedStyle)).toBe(1);
    });

    it("leaves opacity alone with motion on (the scale is the cue)", async () => {
      const { result } = await renderHook(() => useScalePress({ reducedMotionOpacity: true }));
      await act(() => { result.current.pressHandlers.onPressIn(); });
      expect(readOpacity(result.current.animatedStyle)).toBe(1);
    });

    it("settles back on press-out even if the control turned disabled mid-press", async () => {
      mockReduceMotion.value = true;
      let disabled = false;
      const { result, rerender } = await renderHook(() => useScalePress({ reducedMotionOpacity: true, disabled }));
      await act(() => { result.current.pressHandlers.onPressIn(); });
      disabled = true;
      await rerender({});
      await act(() => { result.current.pressHandlers.onPressOut(); });
      expect(readOpacity(result.current.animatedStyle)).toBe(1);
    });
  });
});
