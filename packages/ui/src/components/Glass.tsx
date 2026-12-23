import React, { createContext, useContext, useRef } from "react";
import { Platform, StyleSheet, View, type ViewProps, type ViewStyle } from "react-native";
import { glassEdges, glassMaterials, type GlassMaterial } from "../constants/materials";
import { spacing } from "../constants/spacing";
import { useTheme, withAlpha } from "../hooks/useTheme";
import {
  GlassBackdropView,
  GlassBlurLayer,
  LiquidGlassLayer,
  glassPlatform,
  isBlurAvailable,
  isLiquidGlassSupported,
  useReduceTransparency,
  type GlassViewRef,
} from "./glassLayer";

/**
 * How one `Glass` draws on this device:
 *
 * - `"liquid"`: iOS 26's Liquid Glass (`variant="control"` only).
 * - `"blur"`: the backdrop blurred, the theme tint at the material's `fill`.
 * - `"solid"`: no blur, the tint at the material's higher `solid` alpha.
 */
export type GlassRender = "liquid" | "blur" | "solid";

export type GlassRenderInput = {
  os: "ios" | "android" | "web";
  /** Android API level (`Platform.Version`); 0 elsewhere. */
  apiLevel: number;
  variant: "surface" | "control";
  /** The caller's `blur` prop. */
  blur: boolean;
  reduceTransparency: boolean;
  liquidGlass: boolean;
  /** Android: a `GlassBackdrop` is in scope and this `Glass` is outside it. */
  hasBlurTarget: boolean;
};

/** Android 12: RenderEffect, which `expo-blur`'s target blur needs. */
export const ANDROID_BLUR_MIN_API = 31;

/**
 * Pick the render for one `Glass`. Pure, so the rules are tested without a
 * device. Liquid Glass handles Reduce Transparency itself (the system frosts
 * it), so a control keeps it; everything else goes solid.
 */
export function resolveGlassRender(input: GlassRenderInput): GlassRender {
  if (!input.blur) return "solid";
  if (input.os === "ios" && input.variant === "control" && input.liquidGlass) return "liquid";
  if (input.reduceTransparency) return "solid";
  if (input.os === "android") {
    return input.hasBlurTarget && input.apiLevel >= ANDROID_BLUR_MIN_API ? "blur" : "solid";
  }
  return "blur";
}

const GlassTargetContext = createContext<React.RefObject<GlassViewRef | null> | null>(null);
const InsideBackdropContext = createContext(false);

export interface GlassSceneProps extends ViewProps {
  children?: React.ReactNode;
}

/**
 * The frame a screen's floating glass lives in. Put the moving content in a
 * `GlassBackdrop` and the floating `Glass` chrome beside it, both inside the
 * scene:
 *
 * ```tsx
 * <GlassScene style={{ flex: 1 }}>
 *   <GlassBackdrop style={{ flex: 1 }}>
 *     <ScrollView>…</ScrollView>
 *   </GlassBackdrop>
 *   <Glass variant="control" style={styles.floatingBack}>…</Glass>
 * </GlassScene>
 * ```
 *
 * iOS and web blur whatever is behind a `Glass`, so the scene only matters on
 * Android, where a `Glass` blurs the scene's backdrop and nothing else.
 */
export function GlassScene({ children, ...props }: GlassSceneProps) {
  const target = useRef<GlassViewRef | null>(null);
  return (
    <GlassTargetContext.Provider value={target}>
      <View {...props}>{children}</View>
    </GlassTargetContext.Provider>
  );
}

export interface GlassBackdropProps extends ViewProps {
  children?: React.ReactNode;
}

/**
 * The content floating glass blurs (Android's `BlurTargetView`; a plain
 * `View` elsewhere). A `Glass` inside it, such as a chip on a photo, cannot
 * blur the view it is part of on Android and draws its solid fill there.
 */
export function GlassBackdrop({ children, ...props }: GlassBackdropProps) {
  const target = useContext(GlassTargetContext);
  return (
    <InsideBackdropContext.Provider value={true}>
      <GlassBackdropView ref={target ?? undefined} collapsable={false} {...props}>
        {children}
      </GlassBackdropView>
    </InsideBackdropContext.Provider>
  );
}

export interface GlassProps extends ViewProps {
  children?: React.ReactNode;
  /** How much shows through: `thin` (chips over pictures), `regular` (bars, buttons), `thick` (panels over busy content). */
  material?: GlassMaterial;
  /** `control` is a round button or a bar the user presses: Liquid Glass on iOS 26. */
  variant?: "surface" | "control";
  /** Corner radius. Defaults to a pill (`spacing.radiusFull`). */
  radius?: number;
  /** `false` draws the solid fill everywhere (compare, or a static screen). */
  blur?: boolean;
  /** The tint's color. Defaults to the theme's `background`. */
  tint?: string;
  /** Liquid Glass reacts to touch (iOS 26 controls). */
  interactive?: boolean;
  style?: ViewProps["style"];
}

/**
 * A translucent surface for chrome that floats over moving content: a back
 * button over a photo, a chip, a buy bar, a floating tab bar. Content stays
 * flat; glass over a flat background shows nothing.
 *
 * It draws the same four layers on every platform, so the look holds where
 * blur does not: the blur (`resolveGlassRender`), the theme tint at the
 * material's alpha, a 1px edge with a light along the top, and a soft shadow.
 * iOS 26 controls (`variant="control"`) are Liquid Glass instead.
 *
 * Blur: web `backdrop-filter`; iOS `expo-blur`; Android 12+ `expo-blur`
 * blurring the `GlassBackdrop` of the enclosing `GlassScene`. Both packages
 * are optional peers, loaded when a `Glass` first draws: without `expo-blur`
 * it draws its solid fill, without `expo-glass-effect` a control is the
 * regular material. `npx expo install expo-blur expo-glass-effect` to blur on
 * native.
 */
export function Glass({
  children,
  material = "regular",
  variant = "surface",
  radius = spacing.radiusFull,
  blur = true,
  tint,
  interactive,
  style,
  ...props
}: GlassProps) {
  const { theme, scheme } = useTheme();
  const target = useContext(GlassTargetContext);
  const insideBackdrop = useContext(InsideBackdropContext);
  const reduceTransparency = useReduceTransparency();
  const spec = glassMaterials[scheme][material];
  const edge = glassEdges[scheme];
  const tintColor = tint ?? theme.colors.background;

  const render = resolveGlassRender({
    os: glassPlatform.os,
    apiLevel: glassPlatform.apiLevel,
    variant,
    // No `expo-blur` on native: the solid fill, as with `blur={false}`.
    blur: blur && isBlurAvailable(),
    reduceTransparency,
    liquidGlass: isLiquidGlassSupported(),
    hasBlurTarget: target !== null && !insideBackdrop,
  });

  const shape: ViewStyle = { borderRadius: radius };

  if (render === "liquid") {
    return (
      <View style={[shape, style]} {...props}>
        <LiquidGlassLayer scheme={scheme} radius={radius} interactive={interactive} tintColor={tint} />
        {children}
      </View>
    );
  }

  const alpha = render === "blur" ? spec.fill : spec.solid;
  return (
    <View style={[shape, { boxShadow: edge.shadow } as ViewStyle, style, styles.root]} {...props}>
      <View style={[StyleSheet.absoluteFill, shape, styles.clip]}>
        {render === "blur" ? <GlassBlurLayer spec={spec} scheme={scheme} target={target} /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(tintColor, alpha) }]} />
      </View>
      <View
        style={[
          StyleSheet.absoluteFill,
          shape,
          styles.edge,
          { borderColor: edge.border, boxShadow: `inset 0px 1px 0px ${edge.highlight}` } as ViewStyle,
        ]}
      />
      {children}
    </View>
  );
}

export type AmbientGlowProps = {
  /** One to three colors, strongest first: the glow's light sources. */
  colors: readonly string[];
  /** 0-1, scales every source's alpha. Defaults to 1. */
  intensity?: number;
  style?: ViewProps["style"];
};

/**
 * Each source's place and size, and its peak alpha per scheme (dark needs less).
 * Broad ellipses pushed toward the upper corners and mid-top overlap into one
 * expansive, subtle atmospheric blur rather than tight, focused orbs, while
 * keeping `atY + sizeY <= 100%` so every gradient reaches 0 before the box's
 * bottom edge with no visible seam.
 */
const GLOW_SOURCES = [
  { at: "18% 4%", size: "135% 94%", light: 0.1, dark: 0.075 },
  { at: "86% 6%", size: "125% 90%", light: 0.07, dark: 0.055 },
  { at: "52% 22%", size: "145% 76%", light: 0.045, dark: 0.04 },
] as const;

/** Multi-stop Gaussian-like falloff so each glow tapers imperceptibly to 0 at its edge. */
const GLOW_FALLOFF = [
  { stop: "0%", factor: 1 },
  { stop: "42%", factor: 0.46 },
  { stop: "74%", factor: 0.12 },
  { stop: "100%", factor: 0 },
] as const;

/**
 * Soft colored light that floating glass picks color up from. Two uses fit:
 * behind real media (a cover photo, an artwork), and behind each screen's top
 * as the backdrop of a glass-chrome look (`lumenLook`), where the glass tab bar
 * and headers float over it. Without glass to color, and with no media behind
 * it, a glow is decoration: don't add one to a solid-chrome screen, a card or a
 * button. A card or drawer that should catch light takes the `surface: "lit"`
 * treatment (`useLitSurface`), which lights its own fill, not a glow behind
 * it. Pass theme colors (`theme.colors.*`, or colors sampled from the media),
 * not literals. Draws with a
 * `backgroundImage` of multi-stop radial gradients, which React Native (0.80+)
 * paints natively and the web paints as CSS, so it looks the same everywhere
 * with no image or package. Position it absolutely behind that content; it
 * ignores touches.
 */
export function AmbientGlow({ colors, intensity = 1, style }: AmbientGlowProps) {
  const { scheme } = useTheme();
  const layers = colors.slice(0, GLOW_SOURCES.length).map((color, index) => {
    const source = GLOW_SOURCES[index];
    const peak = Math.max(0, Math.min(1, source[scheme] * intensity));
    const stops = GLOW_FALLOFF.map(({ stop, factor }) => {
      const alpha = Number((peak * factor).toFixed(3));
      return `${withAlpha(color, alpha)} ${stop}`;
    }).join(", ");
    return `radial-gradient(${source.size} at ${source.at}, ${stops})`;
  });
  return (
    <View
      aria-hidden
      style={[styles.glow, { backgroundImage: layers.join(", ") } as ViewStyle, style]}
    />
  );
}

/**
 * Web: the tint and the edge go behind everything else in the `Glass`.
 *
 * Both are absolutely positioned, and a browser paints positioned boxes over
 * content that is not positioned, whatever the order in the document. A `View`
 * child is positioned (react-native-web's reset) and came out on top, but an
 * `Icon` straight inside `Glass` is a bare `<svg>` and was painted under the
 * tint. `-1` puts the two layers under in-flow content and still over the
 * root's own background, since the root is a stacking context (the same
 * reset gives every `View` `z-index: 0`). Native draws siblings in order.
 *
 * `-1` is only safe inside a stacking context: without one the layers would
 * drop behind the root's own background and whatever is under the `Glass`.
 * The reset's `position: relative; z-index: 0` makes one, but a caller's
 * `position: "static"` or `zIndex: "auto"` would undo it, so the root also
 * asks for one by name (`isolation`), after the caller's style.
 */
const behindContent: ViewStyle | undefined = Platform.OS === "web" ? { zIndex: -1 } : undefined;

const styles = /*#__PURE__*/ StyleSheet.create({
  root: Platform.OS === "web" ? ({ isolation: "isolate" } as ViewStyle) : {},
  clip: { overflow: "hidden", pointerEvents: "none", ...behindContent },
  edge: { borderWidth: 1, pointerEvents: "none", ...behindContent },
  glow: { pointerEvents: "none" },
});
