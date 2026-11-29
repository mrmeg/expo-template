import "./forceWebPlatform";
import "@/test/mockTheme";

import React from "react";
import { StyleSheet } from "react-native";
import type { TestInstance } from "test-renderer";
import { durations } from "../../constants/motion";
import { render, screen } from "@testing-library/react-native";

let mockReduceMotion = false;
jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => mockReduceMotion }));

jest.mock("../../lib/haptics", () => ({
  hapticLight: jest.fn(),
  hapticSelection: jest.fn(),
  hapticPress: jest.fn(),
}));

jest.mock("@rn-primitives/switch", () => {
  const ReactActual = require("react");
  const { Pressable, View } = require("react-native");
  return {
    Root: ({ checked, onCheckedChange, disabled, children, style, ...props }: any) =>
      ReactActual.createElement(
        Pressable,
        { accessibilityRole: "switch", onPress: () => !disabled && onCheckedChange?.(!checked), disabled, style, ...props },
        children,
      ),
    Thumb: ({ style, ...props }: any) => ReactActual.createElement(View, { style, ...props, testID: "thumb" }),
  };
});

import { Switch } from "../Switch";

describe("Switch on web", () => {
  it.each([false, true])("retargets the thumb when reduced motion is %s", async (reduced) => {
    mockReduceMotion = reduced;
    const props = { accessibilityLabel: "Notifications", onCheckedChange: jest.fn() };
    const { rerender } = await render(<Switch {...props} checked={false} />);
    const thumbStyle = () => StyleSheet.flatten((screen.getByTestId("thumb").children[0] as TestInstance).props.style);
    expect(thumbStyle()).toMatchObject({
      transitionProperty: "transform",
      transitionDuration: reduced ? "0ms" : `${durations.fast}ms`,
      transform: [{ translateX: 0 }],
    });
    await rerender(<Switch {...props} checked />);
    expect(thumbStyle().transform).toEqual([{ translateX: 20 }]);
    await rerender(<Switch {...props} checked={false} />);
    expect(thumbStyle().transform).toEqual([{ translateX: 0 }]);
  });
});
