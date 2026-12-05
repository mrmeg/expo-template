/**
 * `Badge variant="tinted"`: a status label drawn as a tint of its tone's color
 * with ink of the same hue. The ink must read: at least 4.5:1 against the fill
 * for every tone, in light and dark, at both contrast levels, in every look
 * the kit exports, and in a look with a brand palette of its own.
 */

import React from "react";
import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";

import { colors } from "../../constants/colors";
import { applyLook, classicLook, lumenLook, refinedLook, type Look } from "../../state/looks";
import { useThemeStore } from "../../state/themeStore";
import { Badge, type BadgeTone } from "../Badge";

const TONES: BadgeTone[] = ["success", "warning", "info", "destructive", "neutral"];

/** A look with loud, light brand colors, the hard case for ink on a tint. */
const brightLook: Look = {
  id: "bright",
  name: "Bright",
  colors: {
    light: { success: "#7CFF6B", warning: "#FFE14D", destructive: "#FF6B9A", link: "#5BC8FF", mutedForeground: "#B0B0B0" },
    dark: { success: "#0B6E00", warning: "#7A5C00", destructive: "#8A0030", link: "#003A66", mutedForeground: "#3A3A3A" },
  },
};

const LOOKS = [refinedLook, lumenLook, classicLook, brightLook];

function luminance(color: string): number {
  const hex = color.replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  const channels = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const flat = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

async function renderTone(tone: BadgeTone) {
  await render(<Badge variant="tinted" tone={tone} testID="badge" text="Ready" />);
  return {
    fill: flat(screen.getByTestId("badge")).backgroundColor as string,
    ink: flat(screen.getByText("Ready")).color as string,
  };
}

afterEach(() => {
  applyLook(refinedLook);
  useThemeStore.setState({ userTheme: "system", systemTheme: "light", userContrast: "system", systemContrast: "standard" });
});

describe("Badge variant=\"tinted\"", () => {
  const cases = LOOKS.flatMap((look) =>
    (["light", "dark"] as const).flatMap((scheme) =>
      (["standard", "more"] as const).map((level) => ({ look, scheme, level })),
    ),
  );

  it.each(cases)("$look.id, $scheme, $level contrast: every tone's ink reads at 4.5:1 on its fill", async ({ look, scheme, level }) => {
    applyLook(look);
    useThemeStore.setState({ userTheme: scheme, systemTheme: scheme, hasLoadedTheme: true, userContrast: level });

    const seen = new Set<string>();
    for (const tone of TONES) {
      const { fill, ink } = await renderTone(tone);
      expect([tone, /^#[0-9a-f]{6}$/i.test(fill), /^#[0-9a-f]{6}$/i.test(ink)]).toEqual([tone, true, true]);
      expect([tone, contrast(fill, ink) >= 4.5]).toEqual([tone, true]);
      seen.add(fill);
      await screen.unmount();
    }
    // Five tones, five different tints.
    expect(seen.size).toBe(TONES.length);
  });

  it("tints toward the tone's color: the success fill is greener than the neutral one", async () => {
    useThemeStore.setState({ userTheme: "light", systemTheme: "light", hasLoadedTheme: true });
    const success = await renderTone("success");
    await screen.unmount();
    const neutral = await renderTone("neutral");
    const green = (hex: string) => parseInt(hex.slice(3, 5), 16) - parseInt(hex.slice(1, 3), 16);
    expect(green(success.fill)).toBeGreaterThan(green(neutral.fill));
    // A tint, not the solid status fill.
    expect(success.fill.toLowerCase()).not.toBe(colors.light.colors.success.toLowerCase());
  });

  it("defaults to the neutral tone", async () => {
    useThemeStore.setState({ userTheme: "light", systemTheme: "light", hasLoadedTheme: true });
    const neutral = await renderTone("neutral");
    await screen.unmount();
    await render(<Badge variant="tinted" testID="badge" text="Ready" />);
    expect(flat(screen.getByTestId("badge")).backgroundColor).toBe(neutral.fill);
  });

  it("leaves the solid variants as they were", async () => {
    await render(<Badge variant="destructive" testID="badge" text="Failed" />);
    expect(flat(screen.getByTestId("badge")).backgroundColor).toBe(colors.light.colors.destructive);
  });
});
