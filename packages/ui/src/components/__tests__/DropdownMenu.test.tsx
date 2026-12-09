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
 * closes until its fading view reports the transition's end, and that on web
 * the exiting menu ignores outside presses, so its trigger can reopen it.
 */

import React from "react";
import { Platform, StyleSheet, Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useRootContext, useSubContext } from "@rn-primitives/dropdown-menu";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../DropdownMenu";
import { StyledText } from "../StyledText";
import { spacing } from "../../constants/spacing";

// Mock useTheme hook
jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: {
      colors: {
        text: "#111111",
        border: "#E2E8F0",
        popover: "#FFFFFF",
        muted: "#F1F5F9",
        destructive: "#DC2626",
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
    CheckboxItem: ({ children, ...props }: any) => <Pressable {...props}>{children}</Pressable>,
    RadioItem: ({ children, ...props }: any) => <Pressable {...props}>{children}</Pressable>,
    SubTrigger: ({ children, ...props }: any) => <Pressable {...props}>{children}</Pressable>,
    ItemIndicator: ({ children }: any) => <>{children}</>,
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

  describe("web outside presses", () => {
    const realOS = Platform.OS;

    beforeEach(() => {
      // The kit picks iOS's FullWindowOverlay at module load (Jest runs as
      // iOS); rendered with `Platform.OS` switched to web, it warns.
      jest.spyOn(console, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
      Platform.OS = realOS;
      jest.restoreAllMocks();
    });

    function outsidePress() {
      return { preventDefault: jest.fn() };
    }

    it("does not dismiss a menu that is exiting, so its trigger can reopen it", async () => {
      Platform.OS = "web";
      const callerHandler = jest.fn();
      let setOpen: (open: boolean) => void = () => {};
      function RootCloser() {
        setOpen = useRootContext().onOpenChange;
        return null;
      }

      await render(
        <DropdownMenu>
          <RootCloser />
          <DropdownMenuContent testID="content" onPointerDownOutside={callerHandler}>
            <Text>Rename</Text>
          </DropdownMenuContent>
        </DropdownMenu>
      );

      // Open and shown: an outside press dismisses as usual.
      const whileOpen = outsidePress();
      screen.getByTestId("content").props.onPointerDownOutside(whileOpen);
      expect(callerHandler).toHaveBeenCalledWith(whileOpen);
      expect(whileOpen.preventDefault).not.toHaveBeenCalled();

      // Closed and still fading out: the press that reaches the trigger (which
      // toggles the menu open) is also "outside" the content, and must not
      // dismiss it again.
      await act(() => setOpen(false));
      const whileExiting = outsidePress();
      screen.getByTestId("content").props.onPointerDownOutside(whileExiting);
      expect(callerHandler).toHaveBeenCalledWith(whileExiting);
      expect(whileExiting.preventDefault).toHaveBeenCalled();
    });

    it("leaves native content without an outside-press handler", async () => {
      await render(
        <DropdownMenu>
          <DropdownMenuContent testID="content">
            <Text>Rename</Text>
          </DropdownMenuContent>
        </DropdownMenu>
      );

      expect(screen.getByTestId("content").props.onPointerDownOutside).toBeUndefined();
    });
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

describe("DropdownMenu item states", () => {
  const MUTED = "#F1F5F9";
  const realOS = Platform.OS;

  afterEach(() => {
    Platform.OS = realOS;
    jest.restoreAllMocks();
  });

  function bg(testID: string) {
    return StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor;
  }

  async function renderItems() {
    await render(
      <DropdownMenu>
        <DropdownMenuContent>
          <DropdownMenuItem testID="item"><Text>Rename</Text></DropdownMenuItem>
          <DropdownMenuCheckboxItem testID="check" checked onCheckedChange={() => {}}>
            <Text>Pinned</Text>
          </DropdownMenuCheckboxItem>
          <DropdownMenuRadioItem testID="radio" value="a"><Text>A</Text></DropdownMenuRadioItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger testID="sub"><Text>More</Text></DropdownMenuSubTrigger>
          </DropdownMenuSub>
          <DropdownMenuItem testID="off" disabled><Text>Off</Text></DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  it("fills an item with muted while pressed on native, and clears it on release", async () => {
    await renderItems();
    for (const id of ["item", "check", "radio"]) {
      expect(bg(id)).toBe("transparent");
      await fireEvent(screen.getByTestId(id), "pressIn");
      expect(bg(id)).toBe(MUTED);
      await fireEvent(screen.getByTestId(id), "pressOut");
      expect(bg(id)).toBe("transparent");
    }
  });

  it("fills the highlighted item on focus (Radix moves focus on hover and arrow keys) and clears it on blur", async () => {
    const onFocus = jest.fn();
    await render(
      <DropdownMenu>
        <DropdownMenuContent>
          <DropdownMenuItem testID="item" onFocus={onFocus}><Text>Rename</Text></DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
    await fireEvent(screen.getByTestId("item"), "focus");
    expect(bg("item")).toBe(MUTED);
    expect(onFocus).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByTestId("item"), "blur");
    expect(bg("item")).toBe("transparent");
  });

  it("highlights the sub-menu trigger the same way while its sub-menu is closed", async () => {
    let closeSub: () => void = () => {};
    function SubCloser() {
      const { onOpenChange } = useSubContext();
      closeSub = () => onOpenChange(false);
      return null;
    }
    await render(
      <DropdownMenu>
        <DropdownMenuContent>
          <DropdownMenuSub>
            <SubCloser />
            <DropdownMenuSubTrigger testID="sub"><Text>More</Text></DropdownMenuSubTrigger>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
    );
    await act(() => closeSub());
    expect(bg("sub")).toBe("transparent");
    await fireEvent(screen.getByTestId("sub"), "focus");
    expect(bg("sub")).toBe(MUTED);
    await fireEvent(screen.getByTestId("sub"), "blur");
    expect(bg("sub")).toBe("transparent");
  });

  it("never highlights a disabled item", async () => {
    await renderItems();
    await fireEvent(screen.getByTestId("off"), "focus");
    expect(bg("off")).toBe("transparent");
  });

  it("gives native rows the touch target as their minimum height", async () => {
    await renderItems();
    for (const id of ["item", "check", "radio", "sub"]) {
      expect(StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight).toBe(spacing.touchTarget);
    }
  });

  it('colors a destructive item\'s text with the destructive color', async () => {
    await render(
      <DropdownMenu>
        <DropdownMenuContent>
          <DropdownMenuItem variant="destructive"><StyledText>Delete</StyledText></DropdownMenuItem>
          <DropdownMenuItem><StyledText>Rename</StyledText></DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
    expect(StyleSheet.flatten(screen.getByText("Delete").props.style).color).toBe("#DC2626");
    expect(StyleSheet.flatten(screen.getByText("Rename").props.style).color).not.toBe("#DC2626");
  });
});
