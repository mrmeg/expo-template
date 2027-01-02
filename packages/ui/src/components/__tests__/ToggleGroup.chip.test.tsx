/**
 * ToggleGroup's `chip` variant: filter chips that wrap onto more lines, take
 * their corners from the look's control radius (the `button` shape slot, so
 * they match buttons and fields in every look), and show an optional count.
 * Selection keeps the group's roles: a radio group for `type="single"`, a set
 * of checkable toggles for `type="multiple"`.
 */

import React from "react";
import { StyleSheet, Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { colors } from "../../constants/colors";
import { spacing } from "../../constants/spacing";
import { applyLook, classicLook, refinedLook } from "../../state/looks";
import { useThemeStore } from "../../state/themeStore";
import { StyledText } from "../StyledText";
import { ToggleGroup, ToggleGroupItem } from "../ToggleGroup";

jest.mock("../../lib/haptics", () => ({
  hapticLight: jest.fn(),
  hapticSelection: jest.fn(),
  hapticPress: jest.fn(),
}));

const flat = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

const FILTERS = [
  { value: "waiting", label: "Waiting for pickup", count: 3 },
  { value: "ready", label: "Ready", count: 12 },
  { value: "done", label: "Done today", count: 0 },
  { value: "cancelled", label: "Cancelled by customer" },
];

function Chips(props: { type: "single"; value: string; onValueChange: (v: string | undefined) => void } | {
  type: "multiple";
  value: string[];
  onValueChange: (v: string[]) => void;
}) {
  return (
    <ToggleGroup {...(props as React.ComponentProps<typeof ToggleGroup>)} variant="chip" testID="filters">
      {FILTERS.map((filter) => (
        <ToggleGroupItem key={filter.value} value={filter.value} count={filter.count} testID={`chip-${filter.value}`}>
          <StyledText>{filter.label}</StyledText>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

afterEach(() => {
  applyLook(refinedLook);
  useThemeStore.setState({ userTheme: "system", systemTheme: "light" });
});

describe("ToggleGroup variant=\"chip\"", () => {
  it("lays the chips out as a wrapping row with a gap", async () => {
    await render(<Chips type="single" value="ready" onValueChange={() => {}} />);

    expect(flat(screen.getByTestId("filters"))).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
    });
  });

  it("rounds every chip with the look's control radius, and keeps every border", async () => {
    await render(<Chips type="single" value="ready" onValueChange={() => {}} />);

    for (const filter of FILTERS) {
      const style = flat(screen.getByTestId(`chip-${filter.value}`));
      expect([filter.value, style.borderRadius, style.borderWidth, style.borderLeftWidth]).toEqual([
        filter.value,
        spacing.radiusSm,
        1,
        undefined,
      ]);
    }
  });

  it("follows the look: classic's 10 radius, then an app's own button radius", async () => {
    applyLook(classicLook);
    await render(<Chips type="single" value="ready" onValueChange={() => {}} />);
    expect(flat(screen.getByTestId("chip-waiting")).borderRadius).toBe(10);

    await act(() => useThemeStore.getState().setShape({ button: { borderRadius: 999 } }));
    expect(flat(screen.getByTestId("chip-waiting")).borderRadius).toBe(999);
  });

  it("shows a count beside the label, zero included, and none when unset", async () => {
    await render(<Chips type="single" value="ready" onValueChange={() => {}} />);

    expect(screen.getByTestId("chip-waiting")).toContainElement(screen.getByText("3"));
    expect(screen.getByTestId("chip-ready")).toContainElement(screen.getByText("12"));
    expect(screen.getByTestId("chip-done")).toContainElement(screen.getByText("0"));
    expect(screen.getByTestId("chip-cancelled").queryAll((node) => node.props?.testID === "toggle-group-item-count")).toEqual([]);
  });

  it("single: a radio group whose selected chip is checked, and a press selects another", async () => {
    const onValueChange = jest.fn();
    await render(<Chips type="single" value="ready" onValueChange={onValueChange} />);

    expect(screen.getByTestId("filters").props.role).toBe("radiogroup");
    expect(screen.getByTestId("chip-ready").props.role).toBe("radio");
    expect(screen.getByTestId("chip-ready").props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId("chip-waiting").props.accessibilityState).toMatchObject({ checked: false });

    await fireEvent.press(screen.getByTestId("chip-done"));
    expect(onValueChange).toHaveBeenCalledWith("done");
  });

  it("multiple: a group of checkable toggles, each press adding or removing one", async () => {
    const onValueChange = jest.fn();
    await render(<Chips type="multiple" value={["ready"]} onValueChange={onValueChange} />);

    expect(screen.getByTestId("filters").props.role).toBe("group");
    expect(screen.getByTestId("chip-ready").props.role).toBe("checkbox");
    expect(screen.getByTestId("chip-ready").props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId("chip-waiting").props.accessibilityState).toMatchObject({ checked: false });

    await fireEvent.press(screen.getByTestId("chip-waiting"));
    expect(onValueChange).toHaveBeenLastCalledWith(["ready", "waiting"]);
  });

  it("marks the selected chip with the primary fill and readable ink", async () => {
    await render(<Chips type="single" value="ready" onValueChange={() => {}} />);
    const light = colors.light.colors;

    expect(flat(screen.getByTestId("chip-ready"))).toMatchObject({
      backgroundColor: light.primary,
      borderColor: light.primary,
    });
    expect(flat(screen.getByTestId("chip-waiting"))).toMatchObject({
      backgroundColor: "transparent",
      borderColor: light.input,
    });
    // The label and the count read the ink the chip hands its text: on the
    // primary fill, whichever of foreground and background reads better.
    expect(flat(screen.getByText("12")).color).toBe(light.background);
    expect(flat(screen.getByText("Ready")).color).toBe(light.background);
    expect(flat(screen.getByText("3")).color).toBe(light.foreground);
  });
});

describe("the existing variants keep their joined segments", () => {
  it("default: corners only on the ends, and no gap where a row too wide goes on", async () => {
    await render(
      <ToggleGroup type="single" value="a" onValueChange={() => {}} testID="group">
        <ToggleGroupItem value="a" testID="a"><Text>A</Text></ToggleGroupItem>
        <ToggleGroupItem value="b" testID="b"><Text>B</Text></ToggleGroupItem>
        <ToggleGroupItem value="c" testID="c"><Text>C</Text></ToggleGroupItem>
      </ToggleGroup>,
    );

    expect(flat(screen.getByTestId("group")).gap).toBeUndefined();
    expect(flat(screen.getByTestId("a")).borderTopLeftRadius).toBe(spacing.radiusMd);
    expect(flat(screen.getByTestId("a")).borderTopRightRadius).toBeUndefined();
    expect(flat(screen.getByTestId("b")).borderRadius).toBe(0);
    expect(flat(screen.getByTestId("c"))).toMatchObject({ borderTopRightRadius: spacing.radiusMd });
  });
});

describe("a disabled ToggleGroup", () => {
  it("dims every item and ignores a press, as an item's own disabled does", async () => {
    const onValueChange = jest.fn();
    await render(
      <ToggleGroup type="single" value="a" onValueChange={onValueChange} disabled>
        <ToggleGroupItem value="a" testID="a"><Text>A</Text></ToggleGroupItem>
        <ToggleGroupItem value="b" testID="b"><Text>B</Text></ToggleGroupItem>
      </ToggleGroup>,
    );

    expect(flat(screen.getByTestId("a")).opacity).toBe(0.5);
    expect(flat(screen.getByTestId("b")).opacity).toBe(0.5);
    await fireEvent.press(screen.getByTestId("b"));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("leaves the other items whole when one item is disabled", async () => {
    await render(
      <ToggleGroup type="single" value="a" onValueChange={() => {}}>
        <ToggleGroupItem value="a" testID="a"><Text>A</Text></ToggleGroupItem>
        <ToggleGroupItem value="b" testID="b" disabled><Text>B</Text></ToggleGroupItem>
      </ToggleGroup>,
    );

    expect(flat(screen.getByTestId("a")).opacity).toBe(1);
    expect(flat(screen.getByTestId("b")).opacity).toBe(0.5);
  });
});

describe("the edge of an item", () => {
  afterEach(() => act(() => {
    applyLook(refinedLook);
    useThemeStore.setState({ userTheme: "system", systemTheme: "light" });
  }));

  // `input` is the 3:1 edge every control has; `border` is a hairline for
  // dividers and panels, 1.26:1 on the light background.
  it.each([
    ["default", "light"], ["default", "dark"],
    ["outline", "light"], ["outline", "dark"],
    ["chip", "light"], ["chip", "dark"],
  ] as const)("is `input` unselected and `primary` selected (%s, %s)", async (variant, scheme) => {
    useThemeStore.setState({ userTheme: scheme, hasLoadedTheme: true });
    await render(
      <ToggleGroup type="single" value="b" onValueChange={() => {}} variant={variant}>
        <ToggleGroupItem value="a" testID="a"><Text>A</Text></ToggleGroupItem>
        <ToggleGroupItem value="b" testID="b"><Text>B</Text></ToggleGroupItem>
        <ToggleGroupItem value="c" testID="c"><Text>C</Text></ToggleGroupItem>
      </ToggleGroup>,
    );

    const theme = colors[scheme].colors;
    expect(flat(screen.getByTestId("a")).borderColor).toBe(theme.input);
    expect(flat(screen.getByTestId("b")).borderColor).toBe(theme.primary);
    expect(flat(screen.getByTestId("c")).borderColor).toBe(theme.input);
  });

  it("follows a look's own `input`", async () => {
    applyLook(classicLook);
    await render(
      <ToggleGroup type="single" value={undefined} onValueChange={() => {}} variant="outline">
        <ToggleGroupItem value="a" testID="a"><Text>A</Text></ToggleGroupItem>
      </ToggleGroup>,
    );

    expect(flat(screen.getByTestId("a")).borderColor).toBe(classicLook.colors!.light!.input);
  });
});
