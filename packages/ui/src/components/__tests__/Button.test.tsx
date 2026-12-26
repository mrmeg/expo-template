/**
 * Button component tests
 *
 * Example test file demonstrating testing patterns for this project:
 * - Using @testing-library/react-native
 * - Mocking theme hooks
 * - Testing accessibility
 * - Testing interactions
 */

import React from "react";
import { ActivityIndicator, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";
import type { TestInstance } from "test-renderer";
import { Button, buttonHeights, type ButtonAccessoryProps, type ButtonSize } from "../Button";
import { Icon, type IconComponent } from "../Icon";
import { StyledText } from "../StyledText";
import { useThemeStore } from "../../state/themeStore";
import * as Slot from "@rn-primitives/slot";

const mockScalePressIn = jest.fn();
const mockScalePressOut = jest.fn();

// Mock useTheme hook with new semantic colors
jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: {
      colors: {
        background: "#FFFFFF",
        foreground: "#0F172A",
        card: "#F8FAFC",
        cardForeground: "#0F172A",
        popover: "#FFFFFF",
        popoverForeground: "#0F172A",
        primary: "#18181B",
        primaryForeground: "#FAFAFA",
        secondary: "#F4F4F5",
        secondaryForeground: "#18181B",
        muted: "#F1F5F9",
        mutedForeground: "#64748B",
        accent: "#14B8A6",
        link: "#0F766E",
        destructive: "#EF4444",
        destructiveForeground: "#FFFFFF",
        success: "#22C55E",
        warning: "#F59E0B",
        border: "#E2E8F0",
        input: "#E2E8F0",
        ring: "#A1A1AA",
        overlay: "rgba(0, 0, 0, 0.5)",
      },
    },
    scheme: "light",
    getContrastingColor: (bg: string, light: string, dark: string) => {
      // Simple contrast check for testing
      return bg === "#FFFFFF" || bg === "transparent" ? dark : light;
    },
    // Tag the returned style with the requested preset name so tests can
    // assert *which* shadow preset a component asked for (e.g. Button's
    // "subtle" resting shadow vs. an unshadowed ghost/outline button).
    getShadowStyle: (type: string) => ({ shadowPresetTag: type }),
    getFocusRingStyle: () => ({}),
  }),
}));

function findFlattenedStyleByBackground(nodes: TestInstance[], backgroundColor: string) {
  return nodes
    .map((node) => StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined)
    .find((style) => style?.backgroundColor === backgroundColor);
}

/** Return all host element descendants of the current render tree. */
function getAllHostNodes(): TestInstance[] {
  const root = screen.root;
  if (!root) return [];
  return [root, ...root.queryAll(() => true)];
}

const mockUseScalePressOptions: Array<Record<string, unknown>> = [];
jest.mock("../../hooks/useScalePress", () => ({
  useScalePress: (options: Record<string, unknown>) => ({
    ...(mockUseScalePressOptions.push(options) && {}),
    animatedStyle: {},
    pressHandlers: {
      onPressIn: mockScalePressIn,
      onPressOut: mockScalePressOut,
    },
    scale: { value: 1 },
  }),
}));

describe("Button", () => {
  beforeEach(() => {
    mockScalePressIn.mockClear();
    mockScalePressOut.mockClear();
  });

  describe("Rendering", () => {
    it("renders with children", async () => {
      await render(
        <Button>
          <Text>Click me</Text>
        </Button>
      );

      expect(screen.getByText("Click me")).toBeTruthy();
    });

    it("renders with text prop", async () => {
      await render(<Button text="Submit" />);

      expect(screen.getByText("Submit")).toBeTruthy();
    });

    it("renders different presets", async () => {
      const presets = ["default", "outline", "ghost", "link", "destructive", "secondary"] as const;

      for (const preset of presets) {
        const { unmount } = await render(
          <Button preset={preset}>
            <Text>{preset}</Text>
          </Button>
        );
        expect(screen.getByText(preset)).toBeTruthy();
        await unmount();
      }
    });

    it("renders the default preset with primary color tokens", async () => {
      await render(<Button preset="default" text="Primary action" />);

      const buttonSurface = findFlattenedStyleByBackground(getAllHostNodes(), "#18181B");
      const textStyle = StyleSheet.flatten(screen.getByText("Primary action").props.style) as Record<string, unknown>;

      expect(buttonSurface).toEqual(expect.objectContaining({ backgroundColor: "#18181B" }));
      expect(textStyle).toEqual(expect.objectContaining({ color: "#FAFAFA" }));
    });

    it("renders the secondary preset with secondary color tokens", async () => {
      await render(<Button preset="secondary" text="Secondary action" />);

      const buttonSurface = findFlattenedStyleByBackground(getAllHostNodes(), "#F4F4F5");
      const textStyle = StyleSheet.flatten(screen.getByText("Secondary action").props.style) as Record<string, unknown>;

      expect(buttonSurface).toEqual(expect.objectContaining({ backgroundColor: "#F4F4F5" }));
      expect(textStyle).toEqual(expect.objectContaining({ color: "#18181B" }));
    });

    it("shows the subtle resting shadow on the default preset without opting in", async () => {
      await render(<Button preset="default" text="Primary action" />);

      const buttonSurface = findFlattenedStyleByBackground(getAllHostNodes(), "#18181B");

      expect(buttonSurface).toEqual(expect.objectContaining({ shadowPresetTag: "subtle" }));
    });

    it("keeps ghost and outline presets flat (no shadow) by default", async () => {
      for (const preset of ["ghost", "outline"] as const) {
        const { unmount } = await render(<Button preset={preset} text="Flat" />);

        const allNodes = getAllHostNodes();
        const shadowedNode = allNodes
          .map((node) => StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined)
          .find((style) => style?.shadowPresetTag === "subtle");

        expect(shadowedNode).toBeUndefined();
        await unmount();
      }
    });

    it("lets withShadow=false opt a default-preset button back out of the shadow", async () => {
      await render(<Button preset="default" text="No shadow" withShadow={false} />);

      const allNodes = getAllHostNodes();
      const shadowedNode = allNodes
        .map((node) => StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined)
        .find((style) => style?.shadowPresetTag === "subtle");

      expect(shadowedNode).toBeUndefined();
    });

    it("allows textStyle color to override the button label color", async () => {
      await render(
        <Button
          preset="outline"
          text="Verify"
          textStyle={{ color: "#22C55E" }}
        />
      );

      const textStyle = StyleSheet.flatten(screen.getByText("Verify").props.style) as Record<string, unknown>;

      expect(textStyle).toEqual(expect.objectContaining({ color: "#22C55E" }));
    });

    it("allows nested StyledText color styles to override the button context color", async () => {
      const styles = StyleSheet.create({
        actionLabel: {
          color: "#EF4444",
        },
      });

      await render(
        <Button preset="outline">
          <StyledText style={styles.actionLabel}>Unverify</StyledText>
        </Button>
      );

      const textStyle = StyleSheet.flatten(screen.getByText("Unverify").props.style) as Record<string, unknown>;

      expect(textStyle).toEqual(expect.objectContaining({ color: "#EF4444" }));
    });

    it("renders different sizes", async () => {
      const sizes = [
        ["sm", 28],
        ["md", 32],
        ["lg", 40],
      ] as const;

      for (const [size, minHeight] of sizes) {
        const { unmount } = await render(
          <Button size={size}>
            <Text>{size}</Text>
          </Button>
        );
        const buttonSurface = findFlattenedStyleByBackground(getAllHostNodes(), "#18181B");

        expect(screen.getByText(size)).toBeTruthy();
        expect(buttonSurface).toEqual(expect.objectContaining({ minHeight }));
        await unmount();
      }
    });

    it("applies button size typography to nested StyledText children", async () => {
      await render(
        <Button size="sm">
          <StyledText>Compact</StyledText>
        </Button>
      );

      const textStyle = StyleSheet.flatten(screen.getByText("Compact").props.style) as Record<string, unknown>;

      expect(textStyle.fontSize).toBe(12);
      expect(textStyle.lineHeight).toBeCloseTo(16.8);
    });

    it("disables text selection for button labels", async () => {
      await render(<Button text="Submit" />);

      const label = screen.getByText("Submit");
      const textStyle = StyleSheet.flatten(label.props.style) as Record<string, unknown>;

      expect(label.props.selectable).toBe(false);
      expect(textStyle.userSelect).toBe("none");
    });

    it("renders loading state", async () => {
      await render(
        <Button loading>
          <Text>Loading</Text>
        </Button>
      );

      const allNodes = getAllHostNodes();
      const hiddenContentStyle = allNodes
        .map((node) => StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined)
        .find((style) => style?.opacity === 0);

      const indicators = screen.root!.queryAll((node) => node.type === "ActivityIndicator");
      expect(indicators).toHaveLength(1);
      expect(screen.getByText("Loading")).toBeTruthy();
      expect(hiddenContentStyle).toEqual(expect.objectContaining({ opacity: 0 }));
    });

    describe("the spinner's color", () => {
      const spinnerColor = () =>
        screen.root!.queryAll((node) => node.type === "ActivityIndicator")[0]?.props.color;
      const labelColor = (label: string) =>
        (StyleSheet.flatten(screen.getByText(label).props.style) as Record<string, unknown>).color;

      it("is the label's own color by default", async () => {
        await render(<Button loading text="Save" />);
        expect(spinnerColor()).toBe("#FAFAFA");
        expect(labelColor("Save")).toBe("#FAFAFA");
      });

      it("follows disabledTextStyle, which colors the label while loading", async () => {
        await render(
          <Button loading text="Save" disabledStyle={{ backgroundColor: "#F1F5F9" }} disabledTextStyle={{ color: "#64748B" }} />
        );
        expect(labelColor("Save")).toBe("#64748B");
        expect(spinnerColor()).toBe("#64748B");
      });

      it("lets textStyle win over disabledTextStyle, as on the label", async () => {
        await render(
          <Button loading text="Save" textStyle={{ color: "#123456" }} disabledTextStyle={{ color: "#64748B" }} />
        );
        expect(labelColor("Save")).toBe("#123456");
        expect(spinnerColor()).toBe("#123456");
      });

      it("takes disabledTextStyle when the label is composed from children", async () => {
        await render(
          <Button loading disabledTextStyle={[{ fontSize: 12 }, { color: "#64748B" }]}>
            <Button.Text>Save</Button.Text>
          </Button>
        );
        expect(spinnerColor()).toBe("#64748B");
      });
    });

    it("preserves the previous resting width while a loading label changes", async () => {
      const { rerender } = await render(
        <Button loading={false}>
          <Text>Click to Load</Text>
        </Button>
      );
      const allNodes = getAllHostNodes();
      const buttonSurface = findFlattenedStyleByBackground(allNodes, "#18181B");
      const buttonSurfaceNode = allNodes.find((node) => {
        const style = StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined;
        return style?.backgroundColor === "#18181B";
      });

      expect(buttonSurface).toBeTruthy();
      expect(buttonSurfaceNode).toBeTruthy();

      await fireEvent(buttonSurfaceNode as TestInstance, "layout", {
        nativeEvent: { layout: { width: 128, height: 32 } },
      });

      await rerender(
        <Button loading>
          <Text>Loading...</Text>
        </Button>
      );

      const loadingButtonSurface = findFlattenedStyleByBackground(getAllHostNodes(), "#18181B");

      expect(loadingButtonSurface).toEqual(expect.objectContaining({ width: 128 }));
      expect(screen.getByText("Loading...")).toBeTruthy();
    });

    function surfaceNode(): TestInstance | undefined {
      return getAllHostNodes().find((node) => {
        const style = StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined;
        return style?.backgroundColor === "#18181B";
      });
    }

    it("does not measure itself when it is never given a loading prop", async () => {
      await render(<Button text="Plain" />);

      expect(surfaceNode()).toBeTruthy();
      expect(surfaceNode()!.props.onLayout).toBeUndefined();
    });

    it("measures its resting width once a loading prop is passed, even false", async () => {
      await render(<Button loading={false} text="Save" />);

      expect(typeof surfaceNode()!.props.onLayout).toBe("function");
    });

    it("never measures a full-width button, whose width the container sets", async () => {
      await render(<Button fullWidth loading={false} text="Submit" />);

      expect(surfaceNode()!.props.onLayout).toBeUndefined();
    });
  });

  describe("Accessibility", () => {
    it("has button accessibility role", async () => {
      await render(<Button text="Accessible" />);

      expect(screen.getByRole("button")).toBeTruthy();
    });

    it("indicates disabled state for accessibility", async () => {
      await render(<Button text="Disabled" disabled />);

      const button = screen.getByRole("button");
      expect(button.props.accessibilityState).toEqual(
        expect.objectContaining({
          disabled: true,
          busy: false,
        })
      );
    });

    it("indicates loading/busy state for accessibility", async () => {
      await render(<Button text="Loading" loading />);

      const button = screen.getByRole("button");
      expect(button.props.accessibilityState).toEqual(
        expect.objectContaining({
          busy: true,
        })
      );
    });

    describe("aria-disabled: announced and dimmed, still pressable", () => {
      it.each([
        ["aria-disabled", { "aria-disabled": true } as const],
        ["accessibilityState.disabled", { accessibilityState: { disabled: true } } as const],
      ])("%s announces disabled, fires onPress and skips the press scale", async (_name, props) => {
        const onPress = jest.fn();
        await render(<Button text="Publish" onPress={onPress} {...props} />);

        const button = screen.getByRole("button");
        expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
        // Pressable's own `disabled` stays unset so the press still fires.
        expect(button.props.disabled).toBeFalsy();
        await fireEvent.press(button);
        expect(onPress).toHaveBeenCalledTimes(1);
        expect(mockUseScalePressOptions.at(-1)).toEqual(expect.objectContaining({ disabled: true }));
      });

      it("draws the disabled look (opacity, no shadow) like a blocked button", async () => {
        await render(<Button text="Publish" aria-disabled withShadow />);
        // Walk up from the label to the surface that carries the disabled opacity.
        let node: TestInstance | null = screen.getByText("Publish") as unknown as TestInstance;
        let style: Record<string, unknown> | undefined;
        for (let depth = 0; node && depth < 8; depth++) {
          const flat = StyleSheet.flatten(node.props?.style) as Record<string, unknown> | undefined;
          if (flat?.opacity === 0.5) { style = flat; break; }
          node = node.parent as TestInstance | null;
        }
        expect(style).toBeDefined();
        expect(style?.boxShadow ?? style?.shadowOpacity).toBeUndefined();
      });

      it("keeps blocking presses under `disabled` even with aria-disabled={false}", async () => {
        const onPress = jest.fn();
        await render(<Button text="Save" disabled aria-disabled={false} onPress={onPress} />);
        const button = screen.getByRole("button");
        expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
        await fireEvent.press(button);
        expect(onPress).not.toHaveBeenCalled();
      });

      it("merges a consumer accessibilityState instead of replacing it", async () => {
        await render(<Button text="Tab" loading accessibilityState={{ selected: true }} />);
        expect(screen.getByRole("button").props.accessibilityState).toEqual(
          expect.objectContaining({ selected: true, busy: true, disabled: true })
        );
      });
    });
  });

  describe("Interactions", () => {
    it("calls onPress when pressed", async () => {
      const onPress = jest.fn();

      await render(<Button text="Press me" onPress={onPress} />);

      await fireEvent.press(screen.getByRole("button"));

      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it("does not call onPress when disabled", async () => {
      const onPress = jest.fn();

      await render(<Button text="Disabled" onPress={onPress} disabled />);

      await fireEvent.press(screen.getByRole("button"));

      expect(onPress).not.toHaveBeenCalled();
    });

    it("does not call onPress when loading", async () => {
      const onPress = jest.fn();

      await render(<Button text="Loading" onPress={onPress} loading />);

      await fireEvent.press(screen.getByRole("button"));

      expect(onPress).not.toHaveBeenCalled();
    });

    it("composes focus and blur handlers with internal focus state", async () => {
      const onFocus = jest.fn();
      const onBlur = jest.fn();
      const focusEvent = { nativeEvent: { target: 1 } };
      const blurEvent = { nativeEvent: { target: 1 } };

      await render(<Button text="Focus me" onFocus={onFocus} onBlur={onBlur} />);

      const button = screen.getByRole("button");
      await fireEvent(button, "focus", focusEvent);
      await fireEvent(button, "blur", blurEvent);

      expect(onFocus).toHaveBeenCalledTimes(1);
      expect(onFocus).toHaveBeenCalledWith(focusEvent);
      expect(onBlur).toHaveBeenCalledTimes(1);
      expect(onBlur).toHaveBeenCalledWith(blurEvent);
    });

    it("composes press-in and press-out handlers with scale animation handlers", async () => {
      const onPressIn = jest.fn();
      const onPressOut = jest.fn();
      const pressInEvent = { nativeEvent: { pageX: 10, pageY: 20 } };
      const pressOutEvent = { nativeEvent: { pageX: 15, pageY: 25 } };

      await render(
        <Button
          text="Press me"
          onPressIn={onPressIn}
          onPressOut={onPressOut}
        />
      );

      const button = screen.getByRole("button");
      await fireEvent(button, "pressIn", pressInEvent);
      await fireEvent(button, "pressOut", pressOutEvent);

      expect(mockScalePressIn).toHaveBeenCalledTimes(1);
      expect(onPressIn).toHaveBeenCalledTimes(1);
      expect(onPressIn).toHaveBeenCalledWith(pressInEvent);
      expect(mockScalePressOut).toHaveBeenCalledTimes(1);
      expect(onPressOut).toHaveBeenCalledTimes(1);
      expect(onPressOut).toHaveBeenCalledWith(pressOutEvent);
    });

    it("does not call press-in or press-out handlers when disabled", async () => {
      const onPressIn = jest.fn();
      const onPressOut = jest.fn();

      await render(
        <Button
          text="Disabled"
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          disabled
        />
      );

      const button = screen.getByRole("button");
      await fireEvent(button, "pressIn");
      await fireEvent(button, "pressOut");

      expect(mockScalePressIn).not.toHaveBeenCalled();
      expect(onPressIn).not.toHaveBeenCalled();
      expect(mockScalePressOut).not.toHaveBeenCalled();
      expect(onPressOut).not.toHaveBeenCalled();
    });

    it("does not call press-in or press-out handlers when loading", async () => {
      const onPressIn = jest.fn();
      const onPressOut = jest.fn();

      await render(
        <Button
          text="Loading"
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          loading
        />
      );

      const button = screen.getByRole("button");
      await fireEvent(button, "pressIn");
      await fireEvent(button, "pressOut");

      expect(mockScalePressIn).not.toHaveBeenCalled();
      expect(onPressIn).not.toHaveBeenCalled();
      expect(mockScalePressOut).not.toHaveBeenCalled();
      expect(onPressOut).not.toHaveBeenCalled();
    });
  });

  describe("Accessories", () => {
    it("renders left accessory", async () => {
      const LeftAccessory = () => <Text>Left</Text>;

      await render(
        <Button text="With Left" LeftAccessory={LeftAccessory} />
      );

      expect(screen.getByText("Left")).toBeTruthy();
      expect(screen.getByText("With Left")).toBeTruthy();
    });

    it("renders right accessory", async () => {
      const RightAccessory = () => <Text>Right</Text>;

      await render(
        <Button text="With Right" RightAccessory={RightAccessory} />
      );

      expect(screen.getByText("Right")).toBeTruthy();
      expect(screen.getByText("With Right")).toBeTruthy();
    });

    it("allows icon accessories to consume spacing style without casts", async () => {
      const LeftAccessory = ({ style }: ButtonAccessoryProps) => (
        <Icon name="check" style={style} decorative />
      );

      await render(
        <Button text="With Icon" LeftAccessory={LeftAccessory} />
      );

      expect(screen.getByTestId("icon-check", { includeHiddenElements: true })).toBeTruthy();
      expect(screen.getByText("With Icon")).toBeTruthy();
    });

    it("renders Button.Icon from a component with the button's text color, like a named icon", async () => {
      const Custom = (props: { size: number; color: string }) => <View testID="custom-glyph" {...props} />;

      await render(
        <Button preset="default">
          <Button.Icon component={Custom} />
          <Button.Icon name="check" />
          <Button.Text>Like</Button.Text>
        </Button>
      );

      const custom = screen.getByTestId("custom-glyph", { includeHiddenElements: true });
      // The named icon's SVG root: the color is its `color`, the size its width.
      const named = screen.getByTestId("icon-check", { includeHiddenElements: true });
      // Default preset label color, from the button's text-color context.
      expect(custom.props.color).toBe("#FAFAFA");
      expect(custom.props.color).toBe(named.props.color);
      expect(custom.props.size).toBe(named.props.width);
      // Decorative by default: the label carries the meaning.
      expect(custom.props["aria-hidden"]).toBe(true);
      expect(named.props["aria-hidden"]).toBe(true);
    });

    it("lets Button.Icon take an IconComponent at the type level", () => {
      // Never called: `tsc` checks that any `IconComponent` fits `component`.
      function typeOnly(Glyph: IconComponent) {
        return <Button.Icon component={Glyph} size={16} />;
      }
      expect(typeof typeOnly).toBe("function");
    });

    it("keeps accessories mounted but hidden when loading", async () => {
      const LeftAccessory = () => <Text>Left</Text>;
      const RightAccessory = () => <Text>Right</Text>;

      await render(
        <Button
          text="Loading"
          loading
          LeftAccessory={LeftAccessory}
          RightAccessory={RightAccessory}
        />
      );

      const hiddenContentStyle = getAllHostNodes()
        .map((node) => StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined)
        .find((style) => style?.opacity === 0);

      expect(screen.getByText("Left")).toBeTruthy();
      expect(screen.getByText("Right")).toBeTruthy();
      expect(hiddenContentStyle).toEqual(expect.objectContaining({ opacity: 0 }));
    });
  });

  describe("Theming (setShape / setFonts)", () => {
    afterEach(() => {
      useThemeStore.getState().setShape({});
      useThemeStore.getState().setFonts({});
    });

    it("defaults every preset to the 8 pt radius (radiusSm), not radiusMd", async () => {
      for (const preset of ["default", "outline", "ghost", "secondary"] as const) {
        const { unmount } = await render(<Button preset={preset} text="Default radius" />);

        const radii = getAllHostNodes()
          .map((node) => (StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined)?.borderRadius)
          .filter((radius) => radius !== undefined);

        expect(radii).toContain(8);
        expect(radii).not.toContain(10);
        await unmount();
      }
    });

    it("colors the link preset's label with the link token, not the accent", async () => {
      await render(<Button preset="link" text="Read more" />);

      const color = (StyleSheet.flatten(screen.getByText("Read more").props.style) as Record<string, unknown>).color;
      expect(color).toBe("#0F766E");
    });

    it("applies the setShape button borderRadius to every preset", async () => {
      useThemeStore.getState().setShape({ button: { borderRadius: 9999 } });

      for (const preset of ["default", "outline", "ghost", "secondary"] as const) {
        const { unmount } = await render(<Button preset={preset} text="Pill" />);

        const pillSurface = getAllHostNodes()
          .map((node) => StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined)
          .find((style) => style?.borderRadius === 9999);

        expect(pillSurface).toBeTruthy();
        await unmount();
      }
    });

    it("keeps caller style wins over the setShape radius", async () => {
      useThemeStore.getState().setShape({ button: { borderRadius: 9999 } });

      await render(<Button text="Square" style={{ borderRadius: 4 }} />);

      const surface = findFlattenedStyleByBackground(getAllHostNodes(), "#18181B");
      expect(surface).toEqual(expect.objectContaining({ borderRadius: 4 }));
    });

    it("lets setShape withShadow:false flatten the default preset", async () => {
      useThemeStore.getState().setShape({ button: { withShadow: false } });

      await render(<Button preset="default" text="Flat" />);

      const shadowedNode = getAllHostNodes()
        .map((node) => StyleSheet.flatten(node.props.style) as Record<string, unknown> | undefined)
        .find((style) => style?.shadowPresetTag === "subtle");

      expect(shadowedNode).toBeUndefined();
    });

    it("lets the withShadow prop win over the setShape flag", async () => {
      useThemeStore.getState().setShape({ button: { withShadow: false } });

      await render(<Button preset="default" text="Floats" withShadow />);

      const surface = findFlattenedStyleByBackground(getAllHostNodes(), "#18181B");
      expect(surface).toEqual(expect.objectContaining({ shadowPresetTag: "subtle" }));
    });

    it("resolves the label family through setFonts", async () => {
      useThemeStore.getState().setFonts({
        families: { sansSerif: { regular: "Brand_Regular", medium: "Brand_Medium" } },
      });

      await render(<Button text="Branded" />);

      const textStyle = StyleSheet.flatten(screen.getByText("Branded").props.style) as Record<string, unknown>;
      expect(textStyle.fontFamily).toBe("Brand_Medium");
    });
  });

  describe("Hit target (native)", () => {
    it.each<[ButtonSize, number]>([
      ["sm", 8],
      ["md", 6],
      ["lg", 2],
    ])("size %s applies vertical-only hitSlop so neighbours in a row do not overlap sideways", async (size, slop) => {
      await render(<Button size={size} text="Go" />);

      expect(screen.getByRole("button").props.hitSlop).toEqual({ top: slop, bottom: slop, left: 0, right: 0 });
      expect(screen.queryByTestId("button-hit-target", { includeHiddenElements: true })).toBeNull();
    });

    it("lets a caller hitSlop override the vertical-only default", async () => {
      await render(<Button hitSlop={10} text="Go" />);

      expect(screen.getByRole("button").props.hitSlop).toBe(10);
    });
  });

  describe("Long labels", () => {
    it("lets the label and its wrapper shrink, so it wraps inside the button instead of running out", async () => {
      await render(<Button text="Delete everything in this workspace" />);

      const label = screen.getByText("Delete everything in this workspace");
      const labelStyle = StyleSheet.flatten(label.props.style) as Record<string, unknown>;
      expect(labelStyle.flexShrink).toBe(1);
      // The label's wrapper is the next host View up.
      const wrapperStyle = StyleSheet.flatten(label.parent!.props.style) as Record<string, unknown>;
      expect(wrapperStyle.flexShrink).toBe(1);
      expect(wrapperStyle.minWidth).toBe(0);
    });

    it("keeps an accessory at its own size while the label shrinks", async () => {
      const LeftAccessory = ({ style }: ButtonAccessoryProps) => <View testID="left-accessory" style={style} />;
      await render(<Button text="A long label that wraps" LeftAccessory={LeftAccessory} />);

      const style = StyleSheet.flatten(screen.getByTestId("left-accessory").props.style) as Record<string, unknown>;
      expect(style.flexShrink).toBe(0);
    });
  });

  describe("Alignment in the parent", () => {
    function getAlignWrapper() {
      const wrapper = screen.getByRole("button").parent;
      if (!wrapper) throw new Error("Button has no alignment wrapper");
      return {
        wrapper,
        wrapperStyle: (StyleSheet.flatten(wrapper.props.style) ?? {}) as Record<string, unknown>,
        rootStyle: StyleSheet.flatten(screen.getByRole("button").props.style) as Record<string, unknown>,
      };
    }

    it("follows a centred parent instead of pinning to the start", async () => {
      await render(
        <View testID="parent" style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Button preset="outline" text="Stop" />
        </View>
      );

      const { wrapper, wrapperStyle, rootStyle } = getAlignWrapper();
      expect(wrapper.parent?.props.testID).toBe("parent");
      // The wrapper sets no alignSelf, so the parent's `alignItems: "center"`
      // places it, and it is laid out (not `display: contents`).
      expect(wrapperStyle.alignSelf).toBeUndefined();
      expect(wrapperStyle.display).toBeUndefined();
      // The Pressable stays content-sized inside the wrapper, so in a default
      // stretch column the button is as wide as its content, as before.
      expect(rootStyle.alignSelf).toBe("flex-start");
    });

    it("keeps the wrapper layout-only and the Pressable the accessible, ref'd element", async () => {
      const ref = React.createRef<React.ComponentRef<typeof Button>>();
      await render(<Button ref={ref} text="Go" />);

      const { wrapper } = getAlignWrapper();
      expect(wrapper.props.accessibilityRole).toBeUndefined();
      expect(wrapper.props.accessible).toBeUndefined();
      expect(wrapper.props.onLayout).toBeUndefined();
      expect(ref.current).not.toBeNull();
    });

    it("fullWidth stretches the Pressable as a direct child of the parent", async () => {
      await render(<Button fullWidth text="Continue" />);

      const { wrapperStyle, rootStyle } = getAlignWrapper();
      expect(wrapperStyle.display).toBe("contents");
      expect(rootStyle.alignSelf).toBe("stretch");
    });

    it.each(["center", "flex-end", "stretch"] as const)(
      "an explicit style.alignSelf %s wins over the parent's alignItems",
      async (alignSelf) => {
        await render(
          <View style={{ alignItems: "center" }}>
            <Button text="Go" style={{ alignSelf }} />
          </View>
        );

        const { wrapperStyle, rootStyle } = getAlignWrapper();
        expect(wrapperStyle.display).toBe("contents");
        expect(rootStyle.alignSelf).toBe(alignSelf);
      }
    );

    // A style measured against the parent must not meet a box in between: in
    // Yoga `flex: 1` on the surface fills the wrapper's height (a button as
    // tall as the screen) and `width: "100%"` is 100% of the wrapper.
    it.each([
      { flex: 1 },
      { flexGrow: 1 },
      { flexGrow: 1, flexBasis: 120 },
      { flexShrink: 1 },
      { flexBasis: "50%" },
      { aspectRatio: 1 },
      { width: "100%" },
      { minWidth: "50%" },
      { maxWidth: "50%" },
      { minHeight: "50%" },
      { marginHorizontal: "5%" },
      { position: "absolute", top: 8, left: 8 },
    ] satisfies ViewStyle[])("lays a button with %j out as a direct child of the parent", async (style) => {
      await render(
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Button text="Save" style={[{ marginTop: 4 }, style]} />
        </View>
      );

      const { wrapperStyle, rootStyle } = getAlignWrapper();
      expect(wrapperStyle).toEqual({ display: "contents" });
      // The root keeps the style it had before the wrapper existed.
      expect(rootStyle).toEqual({ alignSelf: "flex-start" });
    });

    it.each([
      { width: 200 },
      { minWidth: 120 },
      { maxWidth: 240 },
      { height: 48 },
      { margin: 12 },
      { paddingHorizontal: "5%" },
      { backgroundColor: "#123456" },
    ] satisfies ViewStyle[])("a button with %j still follows the parent's alignItems", async (style) => {
      await render(
        <View style={{ alignItems: "center" }}>
          <Button text="Save" style={style} />
        </View>
      );

      expect(getAlignWrapper().wrapperStyle.display).toBeUndefined();
    });

    it("fullWidth wins over an explicit style.alignSelf", async () => {
      await render(<Button fullWidth text="Go" style={{ alignSelf: "center" }} />);

      expect(getAlignWrapper().rootStyle.alignSelf).toBe("stretch");
    });
  });

  describe("minTouchTarget", () => {
    it("is off by default and leaves the root Pressable style and tree unchanged", async () => {
      await render(<Button size="sm" text="Compact" />);

      const root = screen.getByRole("button");
      const rootStyle = StyleSheet.flatten(root.props.style) as Record<string, unknown>;
      // Content-sized at the start of the alignment wrapper; no touch-target sizing.
      expect(rootStyle).toEqual({ alignSelf: "flex-start" });
      expect(rootStyle.minHeight).toBeUndefined();
      expect(rootStyle.minWidth).toBeUndefined();
      expect(rootStyle.marginVertical).toBeUndefined();
      expect(rootStyle.marginTop).toBeUndefined();
      expect(rootStyle.marginBottom).toBeUndefined();
      expect(root.props.hitSlop).toEqual({ top: 8, bottom: 8, left: 0, right: 0 });
    });

    it.each<[ButtonSize, number]>([
      ["sm", buttonHeights.sm],
      ["md", buttonHeights.md],
      ["lg", buttonHeights.lg],
    ])("size %s reserves 44 pt of root height with no negative margins while the drawn surface keeps %d pt", async (size, drawnHeight) => {
      await render(<Button size={size} minTouchTarget text="Save" />);

      const root = screen.getByRole("button");
      const rootStyle = StyleSheet.flatten(root.props.style) as Record<string, unknown>;
      expect(rootStyle.minHeight).toBe(44);
      expect(rootStyle.justifyContent).toBe("center");
      expect(rootStyle.minWidth).toBeUndefined();
      expect(rootStyle.margin).toBeUndefined();
      expect(rootStyle.marginVertical).toBeUndefined();
      expect(rootStyle.marginTop).toBeUndefined();
      expect(rootStyle.marginBottom).toBeUndefined();
      // Default hitSlop is suppressed so it does not stack on top of the 44 pt root.
      expect(root.props.hitSlop).toBeUndefined();

      const surface = findFlattenedStyleByBackground(getAllHostNodes(), "#18181B");
      expect(surface?.minHeight).toBe(drawnHeight);
    });

    it("reserves 44 pt of width as well as height for an icon-only Button and centres the drawn surface", async () => {
      await render(
        <Button size="sm" minTouchTarget accessibilityLabel="Like">
          <Button.Icon name="check" />
        </Button>
      );

      const rootStyle = StyleSheet.flatten(screen.getByRole("button").props.style) as Record<string, unknown>;
      expect(rootStyle.minHeight).toBe(44);
      expect(rootStyle.minWidth).toBe(44);
      expect(rootStyle.justifyContent).toBe("center");
      expect(rootStyle.alignItems).toBe("center");

      const surface = findFlattenedStyleByBackground(getAllHostNodes(), "#18181B");
      expect(surface?.minHeight).toBe(28);
    });

    it("works with fullWidth without shrinking width or centering horizontally", async () => {
      await render(<Button size="sm" minTouchTarget fullWidth text="Continue" />);

      const rootStyle = StyleSheet.flatten(screen.getByRole("button").props.style) as Record<string, unknown>;
      expect(rootStyle.alignSelf).toBe("stretch");
      expect(rootStyle.minHeight).toBe(44);
      expect(rootStyle.justifyContent).toBe("center");
      expect(rootStyle.alignItems).toBeUndefined();

      const surface = findFlattenedStyleByBackground(getAllHostNodes(), "#18181B");
      expect(surface?.width).toBe("100%");
      expect(surface?.minHeight).toBe(28);
    });

    it("still forwards press, ref, and accessibility props through an asChild Slot trigger", async () => {
      const triggerPress = jest.fn();
      const buttonPress = jest.fn();
      const triggerRef = React.createRef<unknown>();

      await render(
        <Slot.Pressable
          ref={triggerRef as never}
          onPress={triggerPress}
          accessibilityState={{ expanded: true }}
          accessibilityLabel="Open menu"
        >
          <Button size="sm" minTouchTarget text="Menu" onPress={buttonPress} />
        </Slot.Pressable>
      );

      const root = screen.getByRole("button", { name: "Open menu" });
      const rootStyle = StyleSheet.flatten(root.props.style) as Record<string, unknown>;
      expect(rootStyle.minHeight).toBe(44);
      expect(root.props.accessibilityState).toEqual(expect.objectContaining({ expanded: true }));
      expect(triggerRef.current).toBeTruthy();

      await fireEvent.press(root);
      expect(buttonPress).toHaveBeenCalledTimes(1);
      expect(triggerPress).toHaveBeenCalledTimes(1);
    });
  });
});
