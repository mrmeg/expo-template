/**
 * spacing constants tests
 *
 * Locks in the radius scale (rebased to a 10px default) and its ordering.
 */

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
  function touchTargetOn(os: "ios" | "android" | "web") {
    let value = 0;
    jest.isolateModules(() => {
      // jest-expo's `Platform.select` answers for iOS whatever `OS` says, so
      // stand in for the platform's own lookup while the module loads.
      const { Platform } = require("react-native");
      const realOS = Platform.OS;
      const realSelect = Platform.select;
      Platform.OS = os;
      Platform.select = (specifics: Record<string, unknown>) =>
        os in specifics ? specifics[os] : specifics.default;
      try {
        value = require("../spacing").spacing.touchTarget;
      } finally {
        Platform.OS = realOS;
        Platform.select = realSelect;
      }
    });
    return value;
  }

  it("is 44 pt on iOS and web and 48 dp on Android", () => {
    expect(touchTargetOn("ios")).toBe(44);
    expect(touchTargetOn("web")).toBe(44);
    expect(touchTargetOn("android")).toBe(48);
  });
});
