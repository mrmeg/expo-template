/**
 * DropdownMenu component tests
 *
 * Locks in the accessibility fix for DropdownMenuTrigger: the bare
 * @rn-primitives Trigger renders a RN-Web Pressable without a role, so on web
 * it becomes `role="generic"`. Our wrapper defaults `accessibilityRole="button"`
 * so screen readers and `getByRole("button")` queries work. An explicit role on
 * the trigger (or its `asChild` child) must still win.
 *
 * Also that the menu and a sub-menu animate out: each stays mounted after it
 * closes until its fading view reports the transition's end.
 */

import React from "react";
import { Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useSubContext } from "@rn-primitives/dropdown-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuTrigger,
} from "../DropdownMenu";

// Mock useTheme hook
jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: {
      colors: {
        text: "#111111",
        border: "#E2E8F0",
        popover: "#FFFFFF",
        muted: "#F1F5F9",
      },
    },
    getShadowStyle: () => ({}),
  }),
}));

// Mock @rn-primitives/dropdown-menu: the Trigger renders a Pressable that
// forwards whatever props it receives, mirroring the real web primitive
// (which itself sets no role). Root and Sub hold their own open state, open
// from mount (standing in for a pressed trigger) and exposed through their
// context hooks; the other parts forward their props.
jest.mock("@rn-primitives/dropdown-menu", () => {
  const React = require("react");
  const { View, Pressable } = require("react-native");
  const RootContext = React.createContext(null);
  const SubContext = React.createContext(null);

  function useOpenState(onOpenChange?: (open: boolean) => void) {
    const [open, setOpen] = React.useState(true);
    return {
      open,
      onOpenChange: (next: boolean) => {
        setOpen(next);
        onOpenChange?.(next);
      },
    };
  }

  return {
    Root: ({ children, onOpenChange, ...props }: any) => (
      <RootContext.Provider value={useOpenState(onOpenChange)}>
        <View {...props}>{children}</View>
      </RootContext.Provider>
    ),
    Trigger: ({ children, ...props }: any) => (
      <Pressable {...props}>{children}</Pressable>
    ),
    Group: ({ children, ...props }: any) => <View {...props}>{children}</View>,
    Portal: ({ children }: any) => <>{children}</>,
    Overlay: ({ children, ...props }: any) => (
      <View testID="overlay" {...props}>
        {children}
      </View>
    ),
    Content: ({ children, ...props }: any) => <View {...props}>{children}</View>,
    Item: ({ children, ...props }: any) => <Pressable {...props}>{children}</Pressable>,
    Sub: ({ children, onOpenChange, ...props }: any) => (
      <SubContext.Provider value={useOpenState(onOpenChange)}>
        <View {...props}>{children}</View>
      </SubContext.Provider>
    ),
    SubContent: ({ children, ...props }: any) => <View {...props}>{children}</View>,
    RadioGroup: ({ children, ...props }: any) => <View {...props}>{children}</View>,
    useRootContext: () => React.useContext(RootContext),
    useSubContext: () => React.useContext(SubContext),
  };
});

/** Host views carrying a MotionView's transition-end handler (the fading view). */
function fadingViews() {
  return screen.root!.queryAll((node) => typeof node.props.onCSSTransitionEnd === "function");
}

describe("DropdownMenuTrigger", () => {
  it("defaults accessibilityRole to button", async () => {
    await render(
      <DropdownMenu>
        <DropdownMenuTrigger>
          <></>
        </DropdownMenuTrigger>
      </DropdownMenu>
    );

    expect(screen.getByRole("button")).toBeTruthy();
  });

  it("lets an explicit accessibilityRole override the default", async () => {
    await render(
      <DropdownMenu>
        <DropdownMenuTrigger accessibilityRole="menu">
          <></>
        </DropdownMenuTrigger>
      </DropdownMenu>
    );

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("menu")).toBeTruthy();
  });
});

describe("DropdownMenu exit", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("closes through onOpenChange on an item press and stays mounted until the fade ends", async () => {
    const onOpenChange = jest.fn();
    await render(
      <DropdownMenu onOpenChange={onOpenChange}>
        <DropdownMenuContent testID="content">
          <DropdownMenuItem testID="item">
            <Text>Rename</Text>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );

    // Native: the primitive's own close would clear the trigger position its
    // Portal needs, so the kit turns it off and closes through the root.
    const item = screen.getByTestId("item");
    expect(item.props.closeOnPress).toBe(false);
    expect(screen.getByTestId("overlay").props.closeOnPress).toBe(false);
    await fireEvent.press(item);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // Closed, but still on screen while it animates out, and taking no touches.
    expect(screen.getByText("Rename")).toBeTruthy();
    expect(screen.getByTestId("overlay")).toHaveStyle({ pointerEvents: "none" });

    const fading = fadingViews();
    expect(fading).toHaveLength(1);
    await act(() => fading[0].props.onCSSTransitionEnd());

    expect(screen.queryByText("Rename")).toBeNull();
    expect(screen.queryByTestId("content")).toBeNull();
  });

  it("keeps a closed sub-menu mounted until its own fade ends", async () => {
    let closeSub: (open: boolean) => void = () => {};
    function SubCloser() {
      // The sub-menu's context, as the primitive's SubTrigger reads it.
      closeSub = useSubContext().onOpenChange;
      return null;
    }

    await render(
      <DropdownMenu>
        <DropdownMenuContent>
          <DropdownMenuSub>
            <SubCloser />
            <DropdownMenuSubContent testID="sub-content">
              <Text>Share</Text>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
    );

    expect(fadingViews()).toHaveLength(2);
    await act(() => closeSub(false));

    expect(screen.getByText("Share")).toBeTruthy();

    // The sub-menu's own wrapper fades, not the menu's layer around it.
    const subFade = screen.getByTestId("sub-content").parent!;
    expect(typeof subFade.props.onCSSTransitionEnd).toBe("function");
    await act(() => subFade.props.onCSSTransitionEnd());

    expect(screen.queryByText("Share")).toBeNull();
    expect(fadingViews()).toHaveLength(1);
  });
});
