/**
 * Select component tests
 *
 * Tests trigger rendering and placeholder display, and that the content
 * animates out: it stays mounted after the select closes until its fading
 * layer reports the transition's end.
 */

import React from "react";
import { StyleSheet } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../Select";
import { spacing } from "../../constants/spacing";

// Mock useTheme hook
jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: {
      colors: {
        foreground: "#0F172A",
        background: "#FFFFFF",
        popover: "#18181B",
        popoverForeground: "#F4F4F5",
        text: "#111111",
        border: "#E2E8F0",
        input: "#E2E8F0",
        muted: "#F1F5F9",
        mutedForeground: "#64748B",
        primary: "#18181B",
        accent: "#14B8A6",
        overlay: "rgba(0,0,0,0.5)",
      },
    },
    getShadowStyle: () => ({}),
    getFocusRingStyle: () => ({}),
    getContrastingColor: (_bg: string, fg: string) => fg,
  }),
}));

// Mock @rn-primitives/select
jest.mock("@rn-primitives/select", () => {
  const React = require("react");
  const { View, Pressable, Text } = require("react-native");

  const SelectContext = React.createContext({ value: undefined as any });

  return {
    // Opens on mount, standing in for a pressed trigger; `onOpenChange` is the
    // root's own state, as in the real primitive.
    Root: ({ children, value, onValueChange, onOpenChange, ...props }: any) => {
      const [open, setOpen] = React.useState(true);
      const changeOpen = (next: boolean) => {
        setOpen(next);
        onOpenChange?.(next);
      };
      return (
        <SelectContext.Provider value={{ value, onValueChange, open, onOpenChange: changeOpen }}>
          <View {...props}>{children}</View>
        </SelectContext.Provider>
      );
    },
    Trigger: ({ children, style, ...props }: any) => (
      <Pressable accessibilityRole="button" style={style} {...props}>{children}</Pressable>
    ),
    Value: ({ placeholder, style, ...props }: any) => {
      const { value } = React.use(SelectContext);
      return <Text style={style} {...props}>{value?.label || placeholder}</Text>;
    },
    Content: ({ children, style, ...props }: any) => (
      <View style={style} {...props}>{children}</View>
    ),
    Item: ({ children, value, label, style, ...props }: any) => (
      <SelectContext.Provider value={{ value: { value, label }, onValueChange: jest.fn() }}>
        <Pressable style={style} {...props}>{children}</Pressable>
      </SelectContext.Provider>
    ),
    Group: ({ children, ...props }: any) => <View {...props}>{children}</View>,
    Label: ({ children, ...props }: any) => <Text {...props}>{children}</Text>,
    useRootContext: () => React.use(SelectContext),
    Overlay: ({ children, ...props }: any) => <View {...props}>{children}</View>,
    Portal: ({ children, ...props }: any) => <>{children}</>,
    ItemText: ({ children, ...props }: any) => {
      const { value } = React.use(SelectContext);
      return <Text {...props}>{children ?? value?.label}</Text>;
    },
    ItemIndicator: ({ children, ...props }: any) => <View {...props}>{children}</View>,
    ScrollUpButton: ({ children, ...props }: any) => <View {...props}>{children}</View>,
    ScrollDownButton: ({ children, ...props }: any) => <View {...props}>{children}</View>,
    Viewport: ({ children, ...props }: any) => <View {...props}>{children}</View>,
    Separator: (props: any) => <View {...props} />,
  };
});

describe("Select", () => {
  it("renders trigger with placeholder", async () => {
    await render(
      <Select>
        <SelectTrigger>
          <SelectValue placeholder="Choose a fruit" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="apple" label="Apple" />
        </SelectContent>
      </Select>
    );

    expect(screen.getByText("Choose a fruit")).toBeTruthy();
  });

  it("keeps the value's own width, so a content-sized trigger still shows it", async () => {
    await render(
      <Select>
        <SelectTrigger>
          <SelectValue placeholder="Sort" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="relevance" label="Relevance" />
        </SelectContent>
      </Select>
    );

    // `flex: 1` has a zero basis: in a trigger with no width of its own (a
    // toolbar) the label collapsed and only the chevron showed.
    const style = StyleSheet.flatten(screen.getByText("Sort").props.style);
    expect(style.flex).toBeUndefined();
    expect(style).toMatchObject({ flexGrow: 1, flexShrink: 1 });
  });

  it("draws its edge in the input color and reaches the touch target by slop, not by growing", async () => {
    await render(
      <Select>
        <SelectTrigger>
          <SelectValue placeholder="Plan" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a" label="A" />
        </SelectContent>
      </Select>
    );

    let node: any = screen.getByText("Plan");
    while (node && node.props.hitSlop === undefined) node = node.parent;
    const trigger = StyleSheet.flatten(node.props.style);
    expect(trigger.borderColor).toBe("#E2E8F0");
    // `md` draws 36 tall; the slop on each side brings the target to 44.
    expect(trigger.minHeight + node.props.hitSlop.top + node.props.hitSlop.bottom).toBeGreaterThanOrEqual(spacing.touchTarget);
  });

  it("renders with selected value", async () => {
    await render(
      <Select value={{ value: "apple", label: "Apple" }}>
        <SelectTrigger>
          <SelectValue placeholder="Choose a fruit" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="apple" label="Apple" />
        </SelectContent>
      </Select>
    );

    expect(screen.getAllByText("Apple").length).toBeGreaterThan(0);
  });

  it("renders select items", async () => {
    await render(
      <Select>
        <SelectTrigger>
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a" label="Option A" />
          <SelectItem value="b" label="Option B" />
          <SelectItem value="c" label="Option C" />
        </SelectContent>
      </Select>
    );

    expect(screen.getByText("Option A")).toBeTruthy();
    expect(screen.getByText("Option B")).toBeTruthy();
    expect(screen.getByText("Option C")).toBeTruthy();
  });

  it("styles default item text with popover foreground color", async () => {
    await render(
      <Select>
        <SelectTrigger>
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a" label="Option A" />
        </SelectContent>
      </Select>
    );

    const itemTextStyle = StyleSheet.flatten(screen.getByText("Option A").props.style);

    expect(itemTextStyle).toEqual(expect.objectContaining({
      color: "#F4F4F5",
      fontSize: 14,
      lineHeight: 20,
    }));
  });

  it("does not duplicate label text when text children are also provided", async () => {
    await render(
      <Select>
        <SelectTrigger>
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a" label="Option A" />
        </SelectContent>
      </Select>
    );

    expect(screen.getByText("Option A")).toBeTruthy();
    expect(screen.queryByText("Option AOption A")).toBeNull();
  });
});

describe("SelectContent exit", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("closes through onOpenChange on an item press and stays mounted until the fade ends", async () => {
    const onOpenChange = jest.fn();
    await render(
      <Select onOpenChange={onOpenChange}>
        <SelectTrigger>
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem testID="item-a" value="a" label="Option A" />
        </SelectContent>
      </Select>
    );

    // Native: the primitive's own close would clear the trigger position its
    // Portal needs, so the kit turns it off and closes through the root.
    const item = screen.getByTestId("item-a");
    expect(item.props.closeOnPress).toBe(false);
    await fireEvent.press(item);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // Closed, but the list is still on screen while it animates out.
    expect(screen.getByText("Option A")).toBeTruthy();

    const fading = screen.root!.queryAll((node) => typeof node.props.onCSSTransitionEnd === "function");
    expect(fading).toHaveLength(1);
    await act(() => fading[0].props.onCSSTransitionEnd());

    expect(screen.queryByText("Option A")).toBeNull();
  });
});

describe("Select targets and states", () => {
  const MUTED = "#F1F5F9";
  const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

  async function renderSelect(size?: "sm" | "md" | "lg") {
    await render(
      <Select>
        <SelectTrigger testID="trigger" size={size}>
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem testID="a" value="a" label="Option A" />
          <SelectItem testID="b" value="b" label="Option B" disabled />
        </SelectContent>
      </Select>
    );
  }

  it("grows the trigger with its label (minHeight) and reaches the touch target with vertical slop", async () => {
    await renderSelect("sm");
    expect(flat("trigger").minHeight).toBe(32);
    expect(flat("trigger").height).toBeUndefined();
    // (44 - 32) / 2 above and below; none sideways, so a trigger beside
    // another control never shares its target.
    expect(screen.getByTestId("trigger").props.hitSlop).toEqual({ top: 6, bottom: 6 });
  });

  it("gives native items the touch target as their minimum height", async () => {
    await renderSelect();
    expect(flat("a").minHeight).toBe(spacing.touchTarget);
  });

  it("fills an item with muted while pressed and on focus, never when disabled", async () => {
    await renderSelect();
    expect(flat("a").backgroundColor).toBe("transparent");
    await fireEvent(screen.getByTestId("a"), "pressIn");
    expect(flat("a").backgroundColor).toBe(MUTED);
    await fireEvent(screen.getByTestId("a"), "pressOut");
    expect(flat("a").backgroundColor).toBe("transparent");
    await fireEvent(screen.getByTestId("a"), "focus");
    expect(flat("a").backgroundColor).toBe(MUTED);
    await fireEvent(screen.getByTestId("a"), "blur");
    expect(flat("a").backgroundColor).toBe("transparent");

    await fireEvent(screen.getByTestId("b"), "focus");
    expect(flat("b").backgroundColor).toBe("transparent");
  });
});
