/**
 * Glass layer indirection — iOS variant. See `glassLayer.tsx` for the names
 * every variant exports.
 *
 * Surfaces blur with `expo-blur` (`UIVisualEffectView`) on the ultra-thin
 * system material for the scheme, whose own tint is light, so `Glass`'s
 * theme tint on top sets the color as on the other platforms. Intensity is
 * the effect's strength (0-100), mapped from the material's blur radius.
 *
 * `variant="control"` uses `expo-glass-effect`'s `GlassView` (Liquid Glass)
 * where `isLiquidGlassAvailable()` (iOS 26+, built with Xcode 26), with the
 * app's scheme passed in so the app's own theme toggle wins over the system's.
 * Both packages are optional peers of `@mrmeg/expo-ui`, loaded on first use,
 * never at import, so an app without them can import every entry: without
 * `expo-blur` a `Glass` draws its solid fill, without `expo-glass-effect` a
 * control draws the regular material. Install them to blur
 * (`npx expo install expo-blur expo-glass-effect`).
 */
import React, { useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import type { GlassBackdropViewProps, GlassBlurLayerProps, LiquidGlassLayerProps } from "./glassLayer";

export type { GlassBlurLayerProps, LiquidGlassLayerProps } from "./glassLayer";

type ExpoBlur = typeof import("expo-blur");
type ExpoGlassEffect = typeof import("expo-glass-effect");

// `undefined` until the first try; `null` when the package is not installed.
// Each `require` sits directly in its `try`, which is what lets Metro bundle
// an app that has not installed the package (`allowOptionalDependencies`).
let expoBlur: ExpoBlur | null | undefined;
let expoGlassEffect: ExpoGlassEffect | null | undefined;

function loadExpoBlur(): ExpoBlur | null {
  if (expoBlur === undefined) {
    try {
      expoBlur = require("expo-blur") as ExpoBlur;
    } catch {
      expoBlur = null;
    }
  }
  return expoBlur;
}

function loadExpoGlassEffect(): ExpoGlassEffect | null {
  if (expoGlassEffect === undefined) {
    try {
      expoGlassEffect = require("expo-glass-effect") as ExpoGlassEffect;
    } catch {
      expoGlassEffect = null;
    }
  }
  return expoGlassEffect;
}

/** `expo-blur` is installed. */
export function isBlurAvailable(): boolean {
  return loadExpoBlur() !== null;
}

/** px of blur radius to `BlurView` intensity. 22px reads as about 70. */
const INTENSITY_PER_PX = 3.2;

export function GlassBlurLayer({ spec, scheme }: GlassBlurLayerProps) {
  const BlurView = loadExpoBlur()?.BlurView;
  if (!BlurView) return null;
  return (
    <BlurView
      tint={scheme === "dark" ? "systemUltraThinMaterialDark" : "systemUltraThinMaterialLight"}
      intensity={Math.min(100, Math.round(spec.blur * INTENSITY_PER_PX))}
      style={StyleSheet.absoluteFill}
    />
  );
}

export function GlassBackdropView(props: GlassBackdropViewProps) {
  return <View {...props} />;
}

export function LiquidGlassLayer({ scheme, radius, interactive, tintColor }: LiquidGlassLayerProps) {
  const GlassView = loadExpoGlassEffect()?.GlassView;
  if (!GlassView) return null;
  return (
    <GlassView
      glassEffectStyle="regular"
      colorScheme={scheme}
      isInteractive={interactive}
      tintColor={tintColor}
      style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
    />
  );
}

let liquidGlass: boolean | undefined;

export function isLiquidGlassSupported(): boolean {
  if (liquidGlass === undefined) {
    try {
      liquidGlass = loadExpoGlassEffect()?.isLiquidGlassAvailable() ?? false;
    } catch {
      liquidGlass = false;
    }
  }
  return liquidGlass;
}

/** Settings → Accessibility → Display & Text Size → Reduce Transparency. */
export function useReduceTransparency(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceTransparencyEnabled().then((on) => {
      if (live) setReduce(on);
    }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceTransparencyChanged", setReduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

export const glassPlatform = { os: "ios" as const, apiLevel: 0 };
