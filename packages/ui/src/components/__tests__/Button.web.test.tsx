/**
 * On web, Button reaches a 44pt pointer target through a transparent hit
 * extender inside the drawn box (react-native-web ignores `hitSlop`); the
 * drawn 28/32/40pt box and the Pressable root do not change.
 * `./forceWebPlatform` first, see that file.
 */
import "./forceWebPlatform";

import React from "react";
import { StyleSheet } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";
import type { TestInstance } from "test-renderer";
import { Button, type ButtonSize } from "../Button";

jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: {
      colors: {
        background: "#FFFFFF",
        foreground: "#0F172A",
        card: "#F8FAFC",
        primary: "#18181B",
        primaryForeground: "#FAFAFA",
        secondary: "#F4F4F5",
        secondaryForeground: "#18181B",
        muted: "#F1F5F9",
        mutedForeground: "#64748B",
        destructive: "#EF4444",
        destructiveForeground: "#FFFFFF",
        border: "#E2E8F0",
        ring: "#A1A1AA",
      },
    },
    scheme: "light",
    getContrastingColor: (_bg: string, _light: string, dark: string) => dark,
    getShadowStyle: () => ({}),
    getFocusRingStyle: () => ({}),
  }),
}));

const HIT = "button-hit-target";
const flat = (el: TestInstance) => StyleSheet.flatten(el.props.style) as Record<string, unknown>;
const hit = () => screen.getByTestId(HIT, { includeHiddenElements: true });
const insets = () => {
  const s = flat(hit());
  return { top: s.top, bottom: s.bottom, left: s.left, right: s.right };
};
const hostNodes = (): TestInstance[] => (screen.root ? [screen.root, ...screen.root.queryAll(() => true)] : []);

describe("Button pointer target (web)", () => {
  it.each<[ButtonSize, number]>([
    ["sm", -8],
    ["md", -6],
    ["lg", -2],
  ])("size %s extends the target to 44pt vertically and not horizontally", async (size, slop) => {
    await render(<Button size={size} text="Go" onPress={() => {}} />);

    expect(flat(hit()).position).toBe("absolute");
    expect(insets()).toEqual({ top: slop, bottom: slop, left: 0, right: 0 });
  });

  it("the outline preset adds its border back, so the target still spans 44pt of the border box", async () => {
    await render(<Button preset="outline" text="Go" />);

    expect(insets()).toEqual({ top: -7, bottom: -7, left: -1, right: -1 });
  });

  it("a caller hitSlop object replaces the default, missing sides are 0", async () => {
    await render(<Button hitSlop={{ top: 10, left: 4 }} text="Go" />);

    expect(insets()).toEqual({ top: -10, bottom: 0, left: -4, right: 0 });
  });

  it("a numeric hitSlop applies to all four sides", async () => {
    await render(<Button hitSlop={5} text="Go" />);

    expect(insets()).toEqual({ top: -5, bottom: -5, left: -5, right: -5 });
  });

  it("hitSlop={0} renders no extender", async () => {
    await render(<Button hitSlop={0} text="Go" />);

    expect(screen.queryByTestId(HIT, { includeHiddenElements: true })).toBeNull();
  });

  it("a press on the extender presses the button", async () => {
    const onPress = jest.fn();
    await render(<Button text="Go" onPress={onPress} />);

    await fireEvent.press(hit());

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("a disabled button ignores presses on the extender", async () => {
    const onPress = jest.fn();
    await render(<Button text="Go" onPress={onPress} disabled />);

    await fireEvent.press(hit());

    expect(onPress).not.toHaveBeenCalled();
  });

  it("a disabled button gets a layer of its own, so Chrome draws no band behind a filled label", async () => {
    await render(<Button text="Go" disabled />);
    const surface = (screen.getByText("Go").parent!.parent as TestInstance);
    const style = StyleSheet.flatten(surface.props.style) as Record<string, unknown>;
    expect(style.opacity).toBe(0.5);
    expect(style.willChange).toBe("opacity");

    await render(<Button text="Go" />);
    const enabled = StyleSheet.flatten((screen.getAllByText("Go").at(-1)!.parent!.parent as TestInstance).props.style) as Record<string, unknown>;
    expect(enabled.willChange).toBeUndefined();
  });

  it("the extender is hidden from assistive tech and never focusable", async () => {
    await render(<Button text="Go" />);

    const el = hit();
    expect(el.props["aria-hidden"]).toBe(true);
    // react-native-web writes `tabindex="-1"` for `focusable={false}`, which a
    // click still focuses: the box would take the focus from the button.
    expect(el.props.focusable).toBeUndefined();
    expect(el.props.tabIndex).toBeUndefined();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("the drawn box keeps its minHeight, so nothing visible changes", async () => {
    await render(<Button text="Go" />);

    const box = hostNodes().find((node) => flat(node)?.minHeight === 32);
    expect(box).toBeDefined();
    // The extender lives inside the drawn box, so it is positioned against it.
    expect(box!.queryAll((node) => node.props.testID === HIT).length).toBeGreaterThan(0);
    expect(flat(box!).position).toBe("relative");
  });

  it.each<[ButtonSize, number]>([
    ["sm", 28],
    ["md", 32],
    ["lg", 40],
  ])("minTouchTarget on size %s reserves 44px on the root, keeps the %dpx drawn box, and omits WebHitTarget so they do not stack", async (size, drawnHeight) => {
    await render(<Button size={size} minTouchTarget text="Go" />);

    const rootStyle = flat(screen.getByRole("button"));
    expect(rootStyle.minHeight).toBe(44);
    expect(rootStyle.justifyContent).toBe("center");
    expect(rootStyle.marginVertical).toBeUndefined();
    expect(screen.queryByTestId(HIT, { includeHiddenElements: true })).toBeNull();

    const box = hostNodes().find((node) => flat(node)?.minHeight === drawnHeight);
    expect(box).toBeDefined();
  });

  it("minTouchTarget on an icon-only Button reserves 44×44 on web without stacking WebHitTarget", async () => {
    await render(
      <Button size="sm" minTouchTarget accessibilityLabel="Like">
        <Button.Icon name="check" />
      </Button>
    );

    const rootStyle = flat(screen.getByRole("button"));
    expect(rootStyle.minHeight).toBe(44);
    expect(rootStyle.minWidth).toBe(44);
    expect(rootStyle.alignItems).toBe("center");
    expect(rootStyle.justifyContent).toBe("center");
    expect(screen.queryByTestId(HIT, { includeHiddenElements: true })).toBeNull();
  });

  it("minTouchTarget still honours an explicit caller hitSlop on web", async () => {
    await render(<Button size="sm" minTouchTarget hitSlop={{ top: 4 }} text="Go" />);

    expect(insets()).toEqual({ top: -4, bottom: 0, left: 0, right: 0 });
  });
});
