/**
 * spacing constants tests
 *
 * Locks in the radius scale (rebased to a 10px default) and its ordering.
 */

import fs from "fs";
import path from "path";
import { transformSync } from "@babel/core";
import {
  spacing,
  radiusNone,
  radiusXs,
  radiusSm,
  radiusMd,
  radiusLg,
  radiusXl,
  radius2xl,
  radiusFull,
} from "../spacing";

describe("radius scale", () => {
  it("exposes the rebased radius tokens", () => {
    expect(spacing.radiusNone).toBe(0);
    expect(spacing.radiusXs).toBe(4);
    expect(spacing.radiusSm).toBe(8);
    expect(spacing.radiusMd).toBe(10);
    expect(spacing.radiusLg).toBe(14);
    expect(spacing.radiusXl).toBe(18);
    expect(spacing.radius2xl).toBe(24);
    expect(spacing.radiusFull).toBe(9999);
  });

  it("increases monotonically from none to 2xl", () => {
    const scale = [
      spacing.radiusNone,
      spacing.radiusXs,
      spacing.radiusSm,
      spacing.radiusMd,
      spacing.radiusLg,
      spacing.radiusXl,
      spacing.radius2xl,
    ];

    for (let i = 1; i < scale.length; i++) {
      expect(scale[i]).toBeGreaterThan(scale[i - 1]);
    }
  });

  it("re-exports each radius token individually", () => {
    expect(radiusNone).toBe(spacing.radiusNone);
    expect(radiusXs).toBe(spacing.radiusXs);
    expect(radiusSm).toBe(spacing.radiusSm);
    expect(radiusMd).toBe(spacing.radiusMd);
    expect(radiusLg).toBe(spacing.radiusLg);
    expect(radiusXl).toBe(spacing.radiusXl);
    expect(radius2xl).toBe(spacing.radius2xl);
    expect(radiusFull).toBe(spacing.radiusFull);
  });
});

describe("touch target", () => {
  const SOURCE = path.join(__dirname, "..", "spacing.ts");

  /**
   * `spacing.touchTarget` as a bundle for `platform` reads it: the file
   * compiled by Expo's Babel preset the way Metro calls it, which replaces
   * `process.env.EXPO_OS` with the platform. Jest compiles every file for iOS,
   * so setting the variable inside a test changes nothing.
   */
  function touchTargetIn(platform: "ios" | "android" | "web") {
    const result = transformSync(fs.readFileSync(SOURCE, "utf8"), {
      filename: SOURCE,
      babelrc: false,
      configFile: false,
      presets: [require.resolve("babel-preset-expo")],
      caller: { name: "metro", bundler: "metro", platform } as never,
    });
    const compiled = { exports: {} as { spacing: { touchTarget: number } } };
    new Function("module", "exports", "require", result!.code!)(compiled, compiled.exports, require);
    return compiled.exports.spacing.touchTarget;
  }

  it("is 44 pt on iOS and web and 48 dp on Android", () => {
    expect(touchTargetIn("ios")).toBe(44);
    expect(touchTargetIn("web")).toBe(44);
    expect(touchTargetIn("android")).toBe(48);
  });

  it("loads without react-native, which plain Node cannot import", () => {
    jest.isolateModules(() => {
      jest.doMock("react-native", () => {
        throw new Error("constants/spacing must not load react-native");
      });
      expect(require("../spacing").spacing.touchTarget).toBe(44);
    });
  });
});
