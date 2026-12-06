/**
 * Glass layer indirection — Android variant. See `glassLayer.tsx` for the
 * names every variant exports.
 *
 * Android has no backdrop filter: `expo-blur`'s `BlurView` blurs the content
 * of one `BlurTargetView` (RenderEffect, Android 12 / API 31 and up), named by
 * ref. So `GlassBackdrop` renders that target view, and a `Glass` outside it
 * blurs it. A `Glass` inside the backdrop it would blur, or with no backdrop
 * in scope, or on Android 11 and older, draws its solid fill instead
 * (`resolveGlassRender`).
 *
 * `BlurView` derives both its radius (intensity / `blurReductionFactor`) and
 * its own overlay color (alpha = intensity / 100) from `intensity`; a
 * reduction factor of 1 gives the material's radius in px with a faint
 * overlay that `Glass`'s theme tint then covers.
 *
 * `expo-blur` is an optional peer, loaded on first use, never at import.
 * Without it `GlassBackdrop` is a plain `View` and every `Glass` draws its
 * solid fill.
 */
import React from "react";
import { Platform, StyleSheet, View } from "react-native";
import type { GlassBackdropViewProps, GlassBlurLayerProps, LiquidGlassLayerProps } from "./glassLayer";

export type { GlassBlurLayerProps, LiquidGlassLayerProps } from "./glassLayer";

type ExpoBlur = typeof import("expo-blur");

// `undefined` until the first try; `null` when the package is not installed.
// The `require` sits directly in its `try`, which is what lets Metro bundle an
// app that has not installed the package (`allowOptionalDependencies`).
let expoBlur: ExpoBlur | null | undefined;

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

/** `expo-blur` is installed. */
export function isBlurAvailable(): boolean {
  return loadExpoBlur() !== null;
}

export function GlassBlurLayer({ spec, scheme, target }: GlassBlurLayerProps) {
  const BlurView = loadExpoBlur()?.BlurView;
  if (!BlurView) return null;
  return (
    <BlurView
      blurTarget={target ?? undefined}
      blurMethod="dimezisBlurViewSdk31Plus"
      blurReductionFactor={1}
      intensity={spec.blur}
      tint={scheme === "dark" ? "dark" : "light"}
      style={StyleSheet.absoluteFill}
    />
  );
}

export function GlassBackdropView(props: GlassBackdropViewProps) {
  // Installed or not stays the same for the app's life, so the element type
  // never changes between renders.
  const BlurTargetView = loadExpoBlur()?.BlurTargetView;
  return BlurTargetView ? <BlurTargetView {...props} /> : <View {...props} />;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- every variant takes the same props; this one draws nothing
export function LiquidGlassLayer(_props: LiquidGlassLayerProps) {
  return null;
}

export function isLiquidGlassSupported(): boolean {
  return false;
}

/** Android has no system Reduce Transparency setting. */
export function useReduceTransparency(): boolean {
  return false;
}

export const glassPlatform = {
  os: "android" as const,
  apiLevel: typeof Platform.Version === "number" ? Platform.Version : 0,
};
