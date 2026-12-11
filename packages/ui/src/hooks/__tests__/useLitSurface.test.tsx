/**
 * `surface: "lit"`: Card and Drawer panels catch a soft accent light across
 * their tops; cards also get a 1px top highlight in dark. Flat by default.
 */
import React from "react";
import { StyleSheet } from "react-native";
import { render as renderTree, renderHook, screen } from "@testing-library/react-native";
import { litSurfaceStyle, useLitSurface } from "../useLitSurface";
import { colors } from "../../constants/colors";
import { useThemeStore } from "../../state/themeStore";
import { Card } from "../../components/Card";

beforeEach(() => {
  useThemeStore.setState({
    userTheme: "light",
    systemTheme: "light",
    userContrast: "standard",
    systemContrast: "standard",
    hasLoadedTheme: true,
    colorOverrides: {},
    treatmentOverrides: {},
  });
});

describe("litSurfaceStyle", () => {
  it("lights a card from its top with the given color, reaching 0 at the gradient's edge", () => {
    const style = litSurfaceStyle("card", "#14B8A6", true) as Record<string, string>;
    expect(style.backgroundImage).toBe(
      "radial-gradient(150% 95% at 22% 0%, rgba(20, 184, 166, 0.08) 0%, rgba(20, 184, 166, 0.037) 42%, rgba(20, 184, 166, 0.01) 74%, rgba(20, 184, 166, 0) 100%)",
    );
  });

  it("adds the top highlight to a dark card only", () => {
    expect((litSurfaceStyle("card", "#14B8A6", true) as Record<string, string>).boxShadow).toBe(
      "inset 0px 1px 0px rgba(255, 255, 255, 0.06)",
    );
    expect(litSurfaceStyle("card", "#14B8A6", false)).not.toHaveProperty("boxShadow");
    expect(litSurfaceStyle("panel", "#14B8A6", true)).not.toHaveProperty("boxShadow");
  });

  it("gives a panel a band across its top, not the full height", () => {
    const style = litSurfaceStyle("panel", "#14B8A6", false) as Record<string, string>;
    expect(style.backgroundImage).toMatch(/^radial-gradient\(170% 26% at 18% 0%, rgba\(20, 184, 166, 0.06\) 0%/);
  });
});

describe("useLitSurface", () => {
  it("is null while surfaces are flat (the default)", async () => {
    const { result } = await renderHook(() => useLitSurface("card"));
    expect(result.current).toBeNull();
  });

  it("lights with the theme's accent under surface: lit", async () => {
    useThemeStore.getState().setTreatments({ surface: "lit" });
    useThemeStore.setState({ userTheme: "dark" });
    const { result } = await renderHook(() => useLitSurface("card"));
    expect(result.current).toEqual(litSurfaceStyle("card", colors.dark.colors.accent, true));
  });
});

describe("Card under surface: lit", () => {
  it("draws flat by default and lit when the treatment is on", async () => {
    await renderTree(<Card testID="card" />);
    expect(StyleSheet.flatten(screen.getByTestId("card").props.style)).not.toHaveProperty("backgroundImage");

    useThemeStore.getState().setTreatments({ surface: "lit" });
    await renderTree(<Card testID="card-lit" />);
    const lit = StyleSheet.flatten(screen.getByTestId("card-lit").props.style) as Record<string, unknown>;
    expect(lit.backgroundImage).toEqual(litSurfaceStyle("card", colors.light.colors.accent, false).backgroundImage);
    expect(lit.backgroundColor).toBe(colors.light.colors.card);
  });

  it("keeps the outline and ghost variants flat", async () => {
    useThemeStore.getState().setTreatments({ surface: "lit" });
    await renderTree(<Card testID="outline" variant="outline" />);
    expect(StyleSheet.flatten(screen.getByTestId("outline").props.style)).not.toHaveProperty("backgroundImage");
  });
});
