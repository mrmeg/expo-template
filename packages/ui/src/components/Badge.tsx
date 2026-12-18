import React from "react";
import { View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { useTheme } from "../hooks/useTheme";
import { shapeRadius, useShape } from "../hooks/useShape";
import { spacing } from "../constants/spacing";
import { StyledText } from "./StyledText";
import { createThemedStyles } from "../lib/themedStyles";
import { isSizedByParent } from "../lib/parentAlignment";
import { resolveRawColor, type ResolvedContrast, type Theme, type ThemeColors } from "../constants/colors";

export type BadgeVariant = "default" | "secondary" | "outline" | "destructive" | "tinted";

/** The status a `tinted` badge shows. */
export type BadgeTone = "success" | "warning" | "info" | "destructive" | "neutral";

export interface BadgeProps {
  children?: React.ReactNode;
  text?: string;
  variant?: BadgeVariant;
  /**
   * The status of a `tinted` badge: a tint of the tone's color with ink of
   * the same hue. `success`, `warning` and `destructive` use those tokens,
   * `info` the `link` token, `neutral` `mutedForeground`. The other variants
   * ignore it.
   * @default "neutral"
   */
  tone?: BadgeTone;
  style?: StyleProp<ViewStyle>;
  /** Test ID on the badge `View`. */
  testID?: string;
}

/** The theme token each tone is a tint of. */
const TONE_TOKENS: Record<BadgeTone, keyof ThemeColors> = {
  success: "success",
  warning: "warning",
  info: "link",
  destructive: "destructive",
  neutral: "mutedForeground",
};

/** How much of the tone's color the fill takes over `background`. */
const TINT_AMOUNT = { light: 0.14, dark: 0.2 } as const;

/** The least contrast the ink keeps on its fill (WCAG AA, normal text). */
const MIN_INK_CONTRAST = 4.5;

type Rgb = [number, number, number];

function parseRgb(color: string): Rgb | null {
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(color);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  let hex = color.trim().replace(/^#/, "");
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/**
 * `from` moved `amount` (0-1) of the way to `to`, rounded to whole channels so
 * the contrast is checked on the color that is drawn.
 */
function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return [0, 1, 2].map((i) => Math.round(from[i] + (to[i] - from[i]) * amount)) as Rgb;
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * A `tinted` badge's fill and ink. The fill is the tone's color laid over
 * `background` at `TINT_AMOUNT` (opaque, so the ink's contrast does not depend
 * on the surface under the badge). The ink starts as the tone's color and
 * moves toward `foreground`, in 5% steps, until it reads at 4.5:1 on the fill:
 * darker in light, lighter in dark, keeping the hue. Colors are resolved to
 * literals first (web theme colors are `var(--c-*)`); a color that is not hex
 * or `rgb()` falls back to the `secondary` pair.
 */
function tintedColors(
  colors: ThemeColors,
  tone: BadgeTone,
  scheme: "light" | "dark",
  contrast: ResolvedContrast,
): { fill: string; ink: string } {
  const raw = (color: string) => parseRgb(resolveRawColor(color, scheme, contrast));
  const toneColor = raw(colors[TONE_TOKENS[tone]] as string);
  const background = raw(colors.background);
  const foreground = raw(colors.foreground);
  if (!toneColor || !background || !foreground) {
    return { fill: colors.secondary, ink: colors.secondaryForeground };
  }

  const fill = mix(background, toneColor, TINT_AMOUNT[scheme]);
  for (let step = 0; step <= 20; step += 1) {
    const ink = mix(toneColor, foreground, step / 20);
    if (contrastRatio(ink, fill) >= MIN_INK_CONTRAST) return { fill: toHex(fill), ink: toHex(ink) };
  }
  // A palette whose foreground does not read on its own background: the
  // better of black and white.
  const black: Rgb = [0, 0, 0];
  const white: Rgb = [255, 255, 255];
  const ink = contrastRatio(black, fill) >= contrastRatio(white, fill) ? black : white;
  return { fill: toHex(fill), ink: toHex(ink) };
}

/**
 * Badge Component
 *
 * Small inline status label with pill shape.
 *
 * Usage:
 * ```tsx
 * <Badge>New</Badge>
 * <Badge variant="secondary">Draft</Badge>
 * <Badge variant="outline">Beta</Badge>
 * <Badge variant="destructive">Overdue</Badge>
 * <Badge variant="tinted" tone="success">Paid</Badge>
 * ```
 */
function Badge({ children, text, variant = "default", tone = "neutral", style: styleOverride, testID }: BadgeProps) {
  const { theme, scheme, contrast } = useTheme();
  const styles = themedStyles(theme);
  // Host-app `setShape({ badge })`; the default is a pill.
  const badgeRadius = shapeRadius(useShape("badge"));
  const tinted = variant === "tinted" ? tintedColors(theme.colors, tone, scheme, contrast) : null;
  const badgeContent = text ?? children;
  const textStyle = [
    styles.text,
    variant === "default" && { color: theme.colors.primaryForeground },
    variant === "secondary" && { color: theme.colors.secondaryForeground },
    variant === "outline" && { color: theme.colors.foreground },
    variant === "destructive" && { color: theme.colors.destructiveForeground },
    tinted && { color: tinted.ink },
  ];
  const normalizedChildren = React.Children.toArray(badgeContent);
  const hasOnlyTextChildren = normalizedChildren.every(
    (child) => typeof child === "string" || typeof child === "number",
  );
  // size="sm" + fontWeight="medium" match this badge's fontSize/lineHeight/weight
  // (12/18/500) via the shared StyledText scale — including its "sm" letter
  // spacing and correct native weight-file resolution — instead of a hand-rolled
  // fontSize/fontWeight pair.
  const content = hasOnlyTextChildren ? (
    <StyledText selectable={false} size="sm" fontWeight="medium" style={textStyle}>{normalizedChildren.join("")}</StyledText>
  ) : (
    React.Children.map(badgeContent, (child) => {
      if (typeof child === "string" || typeof child === "number") {
        return <StyledText selectable={false} size="sm" fontWeight="medium" style={textStyle}>{child}</StyledText>;
      }

      return child;
    })
  );

  // Placement in the parent. Like `Button`, a default badge is as wide as its
  // content and follows the parent's `alignItems` (`center` or `flex-end`)
  // through a layout-only wrapper View, while keeping `alignSelf: "flex-start"`
  // inside so it never stretches across a default column. When the caller sets
  // `alignSelf` or a style measured against the parent (`isSizedByParent`), the
  // wrapper uses `display: "contents"` so the badge is laid out directly in the
  // parent.
  const flattenedStyle = styleOverride ? StyleSheet.flatten(styleOverride) : undefined;
  const alignWrapperStyle: ViewStyle | undefined =
    flattenedStyle?.alignSelf || isSizedByParent(flattenedStyle) ? { display: "contents" } : undefined;

  return (
    <View style={alignWrapperStyle}>
      <View
        accessibilityRole="text"
        testID={testID}
        style={[
          styles.badge,
          badgeRadius,
          variant === "default" && styles.default,
          variant === "secondary" && styles.secondary,
          variant === "outline" && styles.outline,
          variant === "destructive" && styles.destructive,
          tinted && { backgroundColor: tinted.fill },
          styleOverride,
        ]}
      >
        {content}
      </View>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    badge: {
      alignSelf: "flex-start",
      borderRadius: spacing.radiusFull,
      paddingHorizontal: 10,
      paddingVertical: 2,
    },
    default: {
      backgroundColor: theme.colors.primary,
    },
    secondary: {
      backgroundColor: theme.colors.secondary,
    },
    outline: {
      backgroundColor: "transparent",
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    destructive: {
      backgroundColor: theme.colors.destructive,
    },
    text: {
      userSelect: "none",
    },
  });

const themedStyles = /*#__PURE__*/ createThemedStyles(createStyles);

export { Badge };
