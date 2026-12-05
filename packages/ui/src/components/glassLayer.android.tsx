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
 */
import React from "react";
import { Platform, StyleSheet } from "react-native";
import { BlurTargetView, BlurView } from "expo-blur";
import type { GlassBackdropViewProps, GlassBlurLayerProps, LiquidGlassLayerProps } from "./glassLayer";

export type { GlassBlurLayerProps, LiquidGlassLayerProps } from "./glassLayer";

export function GlassBlurLayer({ spec, scheme, target }: GlassBlurLayerProps) {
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
  return <BlurTargetView {...props} />;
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
