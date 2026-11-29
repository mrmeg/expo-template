/**
 * Tooltip open state and exit.
 *
 * `@rn-primitives/tooltip` exports no root context hook and its `Root` takes no
 * `open` prop, so `Tooltip` mirrors the primitive's `onOpenChange` into its own
 * context for `TooltipContent`. The mock Root hands its `onOpenChange` to the
 * test, standing in for the primitive opening and closing on a press or hover;
 * the other parts forward their props.
 */

import React from "react";
import { Text } from "react-native";
import { act, render, screen } from "@testing-library/react-native";
import { Tooltip, TooltipContent } from "../Tooltip";

jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: { colors: { popover: "#FFFFFF", border: "#E2E8F0" } },
    getShadowStyle: () => ({}),
    getContrastingColor: (_bg: string, fg: string) => fg,
  }),
}));

jest.mock("react-native-screens", () => ({
  FullWindowOverlay: ({ children }: any) => <>{children}</>,
}));

let mockSetOpen: (open: boolean) => void = () => {};

jest.mock("@rn-primitives/tooltip", () => {
  const { View, Pressable } = require("react-native");
  return {
    Root: ({ children, onOpenChange, delayDuration: _delay, skipDelayDuration: _skip, ...props }: any) => {
      mockSetOpen = onOpenChange;
      return <View {...props}>{children}</View>;
    },
    Trigger: ({ children, ...props }: any) => <Pressable {...props}>{children}</Pressable>,
    Portal: ({ children }: any) => <>{children}</>,
    Overlay: ({ children, ...props }: any) => (
      <View testID="overlay" {...props}>
        {children}
      </View>
    ),
    Content: ({ children, ...props }: any) => <View {...props}>{children}</View>,
  };
});

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

it("mounts on open, stays mounted after close until the fade ends, and still reports onOpenChange", async () => {
  const onOpenChange = jest.fn();
  await render(
    <Tooltip onOpenChange={onOpenChange}>
      <TooltipContent testID="content">
        <Text>Copied</Text>
      </TooltipContent>
    </Tooltip>,
  );

  expect(screen.queryByText("Copied")).toBeNull();

  await act(() => mockSetOpen(true));
  expect(screen.getByText("Copied")).toBeTruthy();
  expect(onOpenChange).toHaveBeenLastCalledWith(true);
  // The two enter frames, then the two frames that start the fade in and
  // move it off its start value, so it has a fade to run out.
  await act(async () => {
    jest.advanceTimersByTime(50);
  });
  await act(async () => {
    jest.advanceTimersByTime(40);
  });

  await act(() => mockSetOpen(false));
  expect(onOpenChange).toHaveBeenLastCalledWith(false);

  // Closed, but still on screen while it animates out, and taking no touches.
  expect(screen.getByText("Copied")).toBeTruthy();
  expect(screen.getByTestId("overlay")).toHaveStyle({ pointerEvents: "none" });

  const fading = screen.root!.queryAll((node) => typeof node.props.onCSSTransitionEnd === "function");
  expect(fading).toHaveLength(1);
  await act(() => fading[0].props.onCSSTransitionEnd());

  expect(screen.queryByText("Copied")).toBeNull();
  expect(screen.queryByTestId("content")).toBeNull();
});
