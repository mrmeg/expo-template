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
import { Glass } from "../Glass";
import { isBlurAvailable } from "../glassLayer";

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
