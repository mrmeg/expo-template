/**
 * ThemeSelector tests
 *
 * The control reads and writes the theme store by default, takes over when
 * controlled, and exposes each segment as a labelled radio.
 */

import React from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import { ThemeSelector } from "../ThemeSelector";
import { Item, ItemActions, ItemContent, ItemTitle } from "../Item";
import { configureExpoUiI18n } from "../../lib/i18n";
import { useThemeStore } from "../../state/themeStore";

jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: {
      dark: false,
      colors: {
        background: "#FFFFFF",
        foreground: "#0F172A",
        muted: "#F1F5F9",
        mutedForeground: "#64748B",
        border: "#E2E8F0",
        ring: "#A1A1AA",
      },
    },
    getFocusRingStyle: () => ({}),
  }),
}));

jest.mock("../../lib/haptics", () => ({ hapticSelection: jest.fn() }));

const { hapticSelection } = jest.requireMock("../../lib/haptics") as { hapticSelection: jest.Mock };

describe("ThemeSelector", () => {
  beforeEach(async () => {
    hapticSelection.mockClear();
    await act(async () => {
      useThemeStore.setState({ userTheme: "system" });
    });
  });

  it("marks the store's preference as the checked radio", async () => {
    await render(<ThemeSelector />);

    expect(screen.getByTestId("theme-selector-system").props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId("theme-selector-dark").props.accessibilityState).toMatchObject({ checked: false });
  });

  it("keeps the native checked state in accessibilityState and adds no aria-checked", async () => {
    await render(<ThemeSelector value="light" />);

    expect(screen.getByTestId("theme-selector-light").props.accessibilityState).toEqual({
      checked: true,
      disabled: false,
    });
    expect(screen.getByTestId("theme-selector-dark").props.accessibilityState).toEqual({
      checked: false,
      disabled: false,
    });
    // aria-checked is the web path; react-native-web 0.21 ignores accessibilityState.
    expect(screen.getByTestId("theme-selector-light").props).not.toHaveProperty("aria-checked");
    expect(screen.getByTestId("theme-selector-dark").props).not.toHaveProperty("aria-checked");
  });

  it("raises the selected segment as the kit's pill: a fill and a shadow, no hairline box", async () => {
    await render(<ThemeSelector value="light" showLabels />);

    const selected = StyleSheet.flatten(screen.getByTestId("theme-selector-light").props.style);
    expect(selected.backgroundColor).toBe("#FFFFFF");
    expect(selected.boxShadow).toEqual(expect.stringContaining("rgba(0, 0, 0"));
    expect(selected.borderWidth).toBeUndefined();

    const idle = StyleSheet.flatten(screen.getByTestId("theme-selector-dark").props.style);
    expect(idle.backgroundColor).toBeUndefined();
    expect(idle.boxShadow).toBeUndefined();
  });

  it("sets segment labels in the kit's base step, which scales with the system text size", async () => {
    await render(<ThemeSelector showLabels />);

    const label = StyleSheet.flatten(screen.getByText("Light").props.style);
    expect(label.fontSize).toBe(14);
    expect(screen.getByText("Light").props.maxFontSizeMultiplier).toBeUndefined();
    expect(screen.getByText("Light").props.adjustsFontSizeToFit).toBe(true);
  });

  it("writes the chosen preference to the store", async () => {
    const setTheme = jest.fn();
    useThemeStore.setState({ setTheme });
    await render(<ThemeSelector />);

    await fireEvent.press(screen.getByTestId("theme-selector-dark"));

    expect(setTheme).toHaveBeenCalledWith("dark");
    expect(hapticSelection).toHaveBeenCalledTimes(1);
  });

  it("ignores a press on the selected segment", async () => {
    const onValueChange = jest.fn();
    await render(<ThemeSelector value="light" onValueChange={onValueChange} />);

    await fireEvent.press(screen.getByTestId("theme-selector-light"));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(hapticSelection).not.toHaveBeenCalled();
  });

  it("uses value and onValueChange when controlled", async () => {
    const onValueChange = jest.fn();
    await render(<ThemeSelector value="dark" onValueChange={onValueChange} />);

    expect(screen.getByTestId("theme-selector-dark").props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId("theme-selector-system"));
    expect(onValueChange).toHaveBeenCalledWith("system");
  });

  it("labels segments for screen readers and shows text only with showLabels", async () => {
    const labels = { system: "Sistema", light: "Claro", dark: "Oscuro" };
    const { rerender } = await render(<ThemeSelector labels={labels} />);

    expect(screen.getByLabelText("Oscuro")).toBeTruthy();
    expect(screen.queryByText("Oscuro")).toBeNull();

    await rerender(<ThemeSelector labels={labels} showLabels />);
    expect(screen.getByText("Oscuro")).toBeTruthy();
  });

  it("blocks presses when disabled", async () => {
    const onValueChange = jest.fn();
    await render(<ThemeSelector value="system" onValueChange={onValueChange} disabled />);

    await fireEvent.press(screen.getByTestId("theme-selector-light"));

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("takes the row title as the group's label inside an Item", async () => {
    await render(
      <Item>
        <ItemContent>
          <ItemTitle>Theme</ItemTitle>
        </ItemContent>
        <ItemActions>
          <ThemeSelector />
        </ItemActions>
      </Item>,
    );

    expect(screen.getByTestId("theme-selector").props.accessibilityLabel).toBe("Theme");
  });

  it("keeps its own accessibilityLabel over the row title", async () => {
    await render(
      <Item>
        <ItemContent>
          <ItemTitle>Theme</ItemTitle>
        </ItemContent>
        <ItemActions>
          <ThemeSelector accessibilityLabel="Appearance" />
        </ItemActions>
      </Item>,
    );

    expect(screen.getByTestId("theme-selector").props.accessibilityLabel).toBe("Appearance");
  });

  describe("Alignment in the parent", () => {
    function getAlignWrapper() {
      const track = screen.getByTestId("theme-selector");
      const wrapper = track.parent;
      if (!wrapper) throw new Error("ThemeSelector has no alignment wrapper");
      return {
        track,
        wrapper,
        wrapperStyle: (StyleSheet.flatten(wrapper.props.style) ?? {}) as Record<string, unknown>,
        trackStyle: StyleSheet.flatten(track.props.style) as Record<string, unknown>,
      };
    }

    it.each(["center", "flex-end"] as const)(
      "compact track follows a parent with alignItems %s instead of pinning to the start",
      async (alignItems) => {
        await render(
          <View testID="parent" style={{ flex: 1, alignItems }}>
            <ThemeSelector />
          </View>
        );

        const { wrapper, wrapperStyle, trackStyle } = getAlignWrapper();
        expect(wrapper.parent?.props.testID).toBe("parent");
        expect(wrapperStyle.alignSelf).toBeUndefined();
        expect(wrapperStyle.display).toBeUndefined();
        expect(trackStyle.alignSelf).toBe("flex-start");
      }
    );

    it("compact track stays content-sized at the start in a default stretch column", async () => {
      await render(
        <View testID="parent">
          <ThemeSelector />
        </View>
      );

      const { wrapper, wrapperStyle, trackStyle } = getAlignWrapper();
      expect(wrapper.parent?.props.testID).toBe("parent");
      expect(wrapperStyle.alignSelf).toBeUndefined();
      expect(wrapperStyle.display).toBeUndefined();
      expect(trackStyle.alignSelf).toBe("flex-start");
    });

    it("compact track stays content-sized in a row parent", async () => {
      await render(
        <View testID="parent" style={{ flexDirection: "row" }}>
          <ThemeSelector />
        </View>
      );

      const { wrapper, wrapperStyle, trackStyle } = getAlignWrapper();
      expect(wrapper.parent?.props.testID).toBe("parent");
      expect(wrapperStyle.alignSelf).toBeUndefined();
      expect(wrapperStyle.display).toBeUndefined();
      expect(trackStyle.alignSelf).toBe("flex-start");
    });

    it("keeps the wrapper layout-only while the track keeps radiogroup role and testID", async () => {
      await render(<ThemeSelector accessibilityLabel="Appearance" />);

      const { track, wrapper } = getAlignWrapper();
      expect(wrapper.props.accessibilityRole).toBeUndefined();
      expect(wrapper.props.accessibilityLabel).toBeUndefined();
      expect(wrapper.props.testID).toBeUndefined();
      expect(track.props.accessibilityRole).toBe("radiogroup");
      expect(track.props.accessibilityLabel).toBe("Appearance");
    });

    it("showLabels stretches the track as a direct child of the parent", async () => {
      await render(
        <View style={{ alignItems: "center" }}>
          <ThemeSelector showLabels />
        </View>
      );

      const { wrapperStyle, trackStyle } = getAlignWrapper();
      expect(wrapperStyle.display).toBe("contents");
      expect(trackStyle.alignSelf).toBe("stretch");
    });

    it("lets an explicit style.alignSelf override showLabels stretch", async () => {
      await render(<ThemeSelector showLabels style={{ alignSelf: "center" }} />);

      const { wrapperStyle, trackStyle } = getAlignWrapper();
      expect(wrapperStyle.display).toBe("contents");
      expect(trackStyle.alignSelf).toBe("center");
    });

    it.each(["flex-start", "center", "flex-end", "stretch", "auto"] as const)(
      "an explicit style.alignSelf %s wins over the parent's alignItems",
      async (alignSelf) => {
        await render(
          <View style={{ alignItems: "center" }}>
            <ThemeSelector style={{ alignSelf }} />
          </View>
        );

        const { wrapperStyle, trackStyle } = getAlignWrapper();
        expect(wrapperStyle.display).toBe("contents");
        expect(trackStyle.alignSelf).toBe(alignSelf);
      }
    );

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
    ] satisfies ViewStyle[])("lays a compact track with %j out as a direct child of the parent", async (style) => {
      await render(
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <ThemeSelector style={[{ marginTop: 4 }, style]} />
        </View>
      );

      const { wrapperStyle, trackStyle } = getAlignWrapper();
      expect(wrapperStyle).toEqual({ display: "contents" });
      expect(trackStyle.alignSelf).toBe("flex-start");
    });

    it.each([
      { width: 200 },
      { minWidth: 120 },
      { maxWidth: 240 },
      { height: 40 },
      { margin: 12 },
      { paddingHorizontal: "5%" },
      { backgroundColor: "#123456" },
    ] satisfies ViewStyle[])("a compact track with %j still follows the parent's alignItems", async (style) => {
      await render(
        <View style={{ alignItems: "center" }}>
          <ThemeSelector style={style} />
        </View>
      );

      expect(getAlignWrapper().wrapperStyle.display).toBeUndefined();
    });
  });

  describe("i18n labels", () => {
    afterEach(() => {
      configureExpoUiI18n(null);
    });

    it("translates default segment labels through configureExpoUiI18n while letting labels prop win", async () => {
      const es: Record<string, string> = {
        "theme.system": "Sistema",
        "theme.light": "Claro",
        "theme.dark": "Oscuro",
      };
      configureExpoUiI18n((key) => es[key] ?? key);

      const { rerender } = await render(<ThemeSelector />);
      expect(screen.getByRole("radio", { name: "Sistema" })).toBeTruthy();
      expect(screen.getByRole("radio", { name: "Claro" })).toBeTruthy();
      expect(screen.getByRole("radio", { name: "Oscuro" })).toBeTruthy();

      await rerender(<ThemeSelector labels={{ dark: "Noche" }} />);
      expect(screen.getByRole("radio", { name: "Noche" })).toBeTruthy();
      expect(screen.getByRole("radio", { name: "Sistema" })).toBeTruthy();
    });
  });
});
