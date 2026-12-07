/**
 * `expo-blur` and `expo-glass-effect` are optional peers, so an app that has
 * not installed them must still be able to import every entry and every
 * component, `components/Glass` included. Both modules are made unresolvable
 * here (requiring either throws, as Metro's and Node's "cannot find module"
 * does), then each entry is loaded in its own module registry.
 *
 * `Glass` loads the packages only when it draws its blur, and without them it
 * draws its translucent `solid` fill: the same tint, edge and shadow as on a
 * device with Reduce Transparency on.
 *
 * Jest resolves `./glassLayer` to the iOS file (jest-expo's default platform);
 * the Android file is loaded directly.
 */
import fs from "fs";
import path from "path";
import React from "react";
import { StyleSheet, View } from "react-native";
import { render, screen } from "@testing-library/react-native";

function mockMissingModule(name: string): never {
  const error = new Error(`Cannot find module '${name}'`) as Error & { code: string };
  error.code = "MODULE_NOT_FOUND";
  throw error;
}

jest.mock("expo-blur", () => mockMissingModule("expo-blur"));
jest.mock("expo-glass-effect", () => mockMissingModule("expo-glass-effect"));
// Not a glass peer: the real `expo-audio` cannot load under Jest at all, so
// `AudioPlayer` loads with the repo's fake, as its own tests do.
jest.mock("expo-audio", () => require("@/test/mocks/expoAudio"));

const componentsDir = path.join(__dirname, "..", "components");

/** Every `components/*` subpath an app can import (the export pattern is `*.tsx`). */
const componentSubpaths = fs
  .readdirSync(componentsDir)
  .filter((file) => file.endsWith(".tsx") && !/\.(native|ios|android|web)\.tsx$/.test(file))
  .map((file) => `@mrmeg/expo-ui/components/${file.replace(/\.tsx$/, "")}`);

const ENTRIES = [
  "@mrmeg/expo-ui",
  "@mrmeg/expo-ui/components",
  "@mrmeg/expo-ui/constants",
  "@mrmeg/expo-ui/hooks",
  "@mrmeg/expo-ui/lib",
  "@mrmeg/expo-ui/state",
];

function load(specifier: string): unknown {
  let loaded: unknown;
  jest.isolateModules(() => {
    loaded = require(specifier);
  });
  return loaded;
}

describe("without expo-blur and expo-glass-effect installed", () => {
  it("really cannot load them (the mocks stand for a missing install)", () => {
    expect(() => load("expo-blur")).toThrow("Cannot find module 'expo-blur'");
    expect(() => load("expo-glass-effect")).toThrow("Cannot find module 'expo-glass-effect'");
  });

  it("found the Glass component among the subpaths", () => {
    expect(componentSubpaths).toContain("@mrmeg/expo-ui/components/Glass");
    expect(componentSubpaths.length).toBeGreaterThan(40);
  });

  it.each(ENTRIES)("imports %s", (entry) => {
    expect(() => load(entry)).not.toThrow();
  });

  it.each(componentSubpaths)("imports %s", (subpath) => {
    expect(() => load(subpath)).not.toThrow();
  });

  it("imports the Android glass layer, which reports no blur", () => {
    const android = load("../components/glassLayer.android") as typeof import("../components/glassLayer.android");
    expect(android.isBlurAvailable()).toBe(false);
    expect(android.isLiquidGlassSupported()).toBe(false);
  });

  it("imports the iOS glass layer, which reports no blur and no Liquid Glass", () => {
    const ios = load("../components/glassLayer.ios") as typeof import("../components/glassLayer.ios");
    expect(ios.isBlurAvailable()).toBe(false);
    expect(ios.isLiquidGlassSupported()).toBe(false);
  });

  it("draws Glass with its translucent solid fill instead of a blur", async () => {
    // The test's own registry, so the component shares React with the renderer.
    const { Glass } = require("../components/Glass") as typeof import("../components/Glass");
    const { colors, glassMaterials } = require("../constants") as typeof import("../constants");
    const { withAlpha } = require("../hooks/useTheme") as typeof import("../hooks/useTheme");

    await render(
      <Glass variant="control" testID="glass">
        <View testID="content" />
      </Glass>,
    );

    expect(screen.getByTestId("glass")).toContainElement(screen.getByTestId("content"));
    const solid = withAlpha(colors.light.colors.background, glassMaterials.light.regular.solid);
    const fills = screen
      .getByTestId("glass")
      .queryAll((node) => StyleSheet.flatten(node.props?.style)?.backgroundColor === solid);
    expect(fills.length).toBeGreaterThan(0);
  });
});
