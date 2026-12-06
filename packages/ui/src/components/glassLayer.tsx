/**
 * Glass layer indirection — web (and default) variant.
 *
 * `Glass` draws its blur through this platform-split module. Every variant
 * exports the same names:
 *
 * - `GlassBlurLayer`: fills its parent with a blur of what is behind it.
 * - `GlassBackdropView`: the view `GlassBackdrop` renders. Android blurs only
 *   the content inside a `BlurTargetView`; elsewhere it is a plain `View`.
 * - `LiquidGlassLayer` / `isLiquidGlassSupported`: iOS 26's Liquid Glass, for
 *   `variant="control"`. Nothing here.
 * - `useReduceTransparency`: the user asked for less transparency.
 * - `isBlurAvailable`: the platform can blur. Native needs `expo-blur`, an
 *   optional peer that each native variant loads on first use, never at
 *   import; without it `Glass` draws its solid fill.
 * - `glassPlatform`: what `resolveGlassRender` needs to know.
 *
 * Web blurs with CSS `backdrop-filter` (react-native-web adds the `-webkit-`
 * prefix Safari needs), so no package is needed here and the server renders
 * the same declaration the client hydrates.
 */
import React, { useSyncExternalStore } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import type { GlassMaterialSpec } from "../constants/materials";

/** `View`'s props, `ref` included (React 19 passes it as a prop). */
export type GlassBackdropViewProps = React.ComponentProps<typeof View>;
export type GlassViewRef = React.ComponentRef<typeof View>;

export type GlassBlurLayerProps = {
  spec: GlassMaterialSpec;
  scheme: "light" | "dark";
  /** Android: the backdrop to blur (`GlassBackdrop`'s view). */
  target?: React.RefObject<GlassViewRef | null> | null;
};

export function GlassBlurLayer({ spec }: GlassBlurLayerProps) {
  const filter = `blur(${spec.blur}px) saturate(${spec.saturate}%)`;
  return <View style={[StyleSheet.absoluteFill, { backdropFilter: filter } as ViewStyle]} />;
}

export function GlassBackdropView(props: GlassBackdropViewProps) {
  return <View {...props} />;
}

export type LiquidGlassLayerProps = {
  scheme: "light" | "dark";
  radius: number;
  interactive?: boolean;
  tintColor?: string;
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- every variant takes the same props; this one draws nothing
export function LiquidGlassLayer(_props: LiquidGlassLayerProps) {
  return null;
}

export function isLiquidGlassSupported(): boolean {
  return false;
}

/** CSS `backdrop-filter` needs no package. */
export function isBlurAvailable(): boolean {
  return true;
}

const REDUCED_TRANSPARENCY = "(prefers-reduced-transparency: reduce)";

function reducedTransparencyQuery(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  return window.matchMedia(REDUCED_TRANSPARENCY);
}

function subscribeReducedTransparency(onChange: () => void): () => void {
  const query = reducedTransparencyQuery();
  query?.addEventListener?.("change", onChange);
  return () => query?.removeEventListener?.("change", onChange);
}

/**
 * `prefers-reduced-transparency`. False on the server and while hydrating (so
 * the markup matches), then the media query's answer.
 */
export function useReduceTransparency(): boolean {
  return useSyncExternalStore(
    subscribeReducedTransparency,
    () => reducedTransparencyQuery()?.matches ?? false,
    () => false,
  );
}

export const glassPlatform = { os: "web" as const, apiLevel: 0 };
