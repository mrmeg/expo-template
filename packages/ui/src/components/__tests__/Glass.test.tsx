/**
 * `Glass` with `expo-blur` installed (jest-expo's iOS): it loads the package
 * when it draws and blurs, the tint at the material's lighter `fill` alpha.
 * `../../__tests__/optionalGlassPeers.test.tsx` covers the app without it.
 */
import React from "react";
import { StyleSheet, View } from "react-native";
import { render, screen } from "@testing-library/react-native";

import { colors } from "../../constants/colors";
import { glassMaterials } from "../../constants/materials";
import { withAlpha } from "../../hooks/useTheme";
import { AmbientGlow, Glass } from "../Glass";
import { isBlurAvailable } from "../glassLayer";

const processBackgroundImage = require("react-native/Libraries/StyleSheet/processBackgroundImage")
  .default as (value: string) => ReadonlyArray<{
  type: string;
  colorStops: ReadonlyArray<{ color: unknown; position: unknown }>;
}>;

function hasFill(alpha: number): boolean {
  const fill = withAlpha(colors.light.colors.background, alpha);
  return screen
    .getByTestId("glass")
    .queryAll((node) => StyleSheet.flatten(node.props?.style)?.backgroundColor === fill).length > 0;
}

describe("Glass with expo-blur installed", () => {
  it("finds the package", () => {
    expect(isBlurAvailable()).toBe(true);
  });

  it("blurs, with the tint at the material's fill alpha", async () => {
    await render(
      <Glass testID="glass">
        <View />
      </Glass>,
    );
    expect(hasFill(glassMaterials.light.regular.fill)).toBe(true);
    expect(hasFill(glassMaterials.light.regular.solid)).toBe(false);
  });

  it("still draws the solid fill when asked to", async () => {
    await render(
      <Glass testID="glass" blur={false}>
        <View />
      </Glass>,
    );
    expect(hasFill(glassMaterials.light.regular.solid)).toBe(true);
  });

  it("loads the package on first use, not when Glass is imported", () => {
    let loads = 0;
    jest.isolateModules(() => {
      jest.doMock("expo-blur", () => {
        loads += 1;
        return jest.requireActual("expo-blur");
      });
      require("../Glass");
      const layer = require("../glassLayer.ios") as typeof import("../glassLayer.ios");
      expect(loads).toBe(0);
      expect(layer.isBlurAvailable()).toBe(true);
      expect(loads).toBe(1);
    });
    jest.dontMock("expo-blur");
  });
});

describe("AmbientGlow", () => {
  function getGlowBg(): string {
    const glowNode = screen
      .getByTestId("ambient-host")
      .queryAll((node) => typeof (StyleSheet.flatten(node.props?.style) as { backgroundImage?: unknown })?.backgroundImage === "string")[0];
    expect(glowNode).toBeDefined();
    return (StyleSheet.flatten(glowNode.props.style) as { backgroundImage: string }).backgroundImage;
  }

  it("renders broad, subtle multi-stop radial gradients that React Native parses cleanly", async () => {
    await render(
      <View testID="ambient-host">
        <AmbientGlow colors={["#0F766E", "#A78BFA", "#FDBA74"]} />
      </View>,
    );
    const bg = getGlowBg();

    const parsed = processBackgroundImage(bg);
    expect(parsed).toHaveLength(3);
    for (const layer of parsed) {
      expect(layer.type).toBe("radial-gradient");
      expect(layer.colorStops).toHaveLength(4);
      for (const stop of layer.colorStops) expect(stop.color).not.toBeNull();
    }
    expect(bg).toContain("135% 94% at 18% 4%");
    expect(bg).toContain("0.1) 0%");
    expect(bg).toContain("0) 100%");
    // Every source must reach 0 before the bottom of the box so callers without a veil see no seam.
    const matches = [...bg.matchAll(/radial-gradient\(\d+% (\d+)% at \d+% (\d+)%/g)];
    expect(matches).toHaveLength(3);
    for (const [, sizeY, atY] of matches) {
      expect(Number(atY) + Number(sizeY)).toBeLessThanOrEqual(100);
    }
  });

  it("scales alphas by intensity and clamps to [0, 1]", async () => {
    await render(
      <View testID="ambient-host">
        <AmbientGlow colors={["#0F766E"]} intensity={0.5} />
      </View>,
    );
    const bg = getGlowBg();
    expect(bg).toContain("rgba(15, 118, 110, 0.05) 0%");
    expect(bg).toContain("rgba(15, 118, 110, 0) 100%");
  });

  it("keeps text and muted text at ≥ 4.5:1 contrast over the peak glow in light and dark modes", async () => {
    const channel = (v: number) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    const hexRgb = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16));
    const lum = (rgb: number[]) => {
      const [r, g, b] = rgb.map(channel);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: number[], b: number[]) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const over = (fg: number[], bg: number[], a: number) => fg.map((v, i) => v * a + bg[i] * (1 - a));

    await render(
      <View testID="ambient-host">
        <AmbientGlow colors={["#FF8A4C", "#FFC857", "#FF5E8A"]} />
      </View>,
    );
    const bg = getGlowBg();
    const peakAlphas = [...bg.matchAll(/rgba\(\d+, \d+, \d+, ([\d.]+)\) 0%/g)].map((m) => Number(m[1]));
    expect(peakAlphas).toHaveLength(3);
    const maxPeak = Math.max(...peakAlphas);

    for (const scheme of ["light", "dark"] as const) {
      const ground = hexRgb(colors[scheme].colors.background);
      const text = hexRgb(colors[scheme].colors.text);
      const dim = hexRgb(colors[scheme].colors.textDim);
      for (const hex of ["#FFC857", "#FF8A4C", "#FF5E8A", "#A77BFF", "#6C8CFF"]) {
        const surface = over(hexRgb(hex), ground, maxPeak);
        expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(dim, surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
