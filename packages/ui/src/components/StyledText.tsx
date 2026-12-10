import { use, type ComponentRef, type Ref } from "react";
import { Platform, Text as RNText, TextProps as RNTextProps, StyleSheet } from "react-native";
import { useTheme } from "../hooks/useTheme";
import { resolveFontStyle, type FontVariant } from "../constants/fonts";
import { useFontSettings } from "../lib/scopeContexts";
import { useTreatment } from "../hooks/useTreatment";
import { translateText } from "../lib/i18n";
import { TextColorContext, TextSelectabilityContext, TextStyleContext } from "./StyledText.context";

/**
 * Font size variants for the type scale (Allo sans-serif / Georgia serif)
 */
export type FontSize = "xs" | "sm" | "base" | "body" | "lg" | "xl" | "xxl" | "display";

/**
 * Semantic text variants for different use cases
 */
export type SemanticVariant = "title" | "heading" | "subheading" | "body" | "caption" | "label" | "eyebrow";

/**
 * Font weight options
 */
export type FontWeight = "light" | "regular" | "medium" | "semibold" | "bold";

/**
 * Text alignment options
 */
export type TextAlign = "left" | "center" | "right" | "justify" | "auto";

const FONT_SIZES: Record<FontSize, number> = {
  xs: 11,
  sm: 12,
  base: 14,
  body: 15,
  lg: 18,
  xl: 22,
  xxl: 28,
  display: 34,
};

/**
 * How far text grows with the system text size (native; the web has no font
 * scale here). Body and small text follow it all the way. Larger text stops at
 * this many points, which is where the platforms' own titles stop: at the
 * largest accessibility size iOS draws Large Title at 60 pt and Body at 53, so
 * a title grows 1.8x where body text grows 3.1x. Without it a 34 pt heading
 * reaches 105 pt and breaks mid-word on a phone.
 */
const MAX_SCALED_FONT_SIZE = 58;
/** Sizes up to this one are never capped. */
const UNCAPPED_FONT_SIZE = 18;

function maxFontScaleFor(fontSize: number): number | undefined {
  return fontSize > UNCAPPED_FONT_SIZE ? Math.max(1, MAX_SCALED_FONT_SIZE / fontSize) : undefined;
}

const LINE_HEIGHTS: Record<FontSize, number> = {
  xs: 16.5,
  sm: 18,
  base: 21,
  body: 24.75,
  lg: 27,
  xl: 26.4,
  xxl: 33.6,
  display: 40.8,
};

// Per-size tracking (px), derived from em targets (em × fontSize, rounded to
// 2 decimals): tight tracking on large headings, neutral through body text,
// positive tracking on small/micro labels so they don't read cramped at size.
// RN's `letterSpacing` is px, not em, hence the pre-multiplied values here.
const LETTER_SPACING: Record<FontSize, number> = {
  xs: 0.11,     // +0.01em × 11
  sm: 0.06,     // +0.005em × 12
  base: 0,
  body: 0,
  lg: -0.09,    // -0.005em × 18
  xl: -0.22,    // -0.01em × 22
  xxl: -0.42,   // -0.015em × 28
  display: -0.68, // -0.02em × 34
};

// Eyebrow/overline tracking is deliberately wider than the "sm" default
// above — it's a distinct uppercase-label treatment, not the same tracking
// used for ordinary small text at that size. +0.08em × 12px (sm fontSize).
const EYEBROW_LETTER_SPACING = 0.96;

// The `eyebrow` treatment "sentence" (the default): 13 medium, as written, no
// tracking. There is no 13 step in `FontSize` (adding one would widen the
// public type), so the eyebrow role carries its own size, at the 1.5 line-height
// ratio the `sm` step uses. "uppercase" keeps the `sm` / semibold / EYEBROW
// values above and below.
const EYEBROW_SENTENCE = { fontSize: 13, lineHeight: 19.5, letterSpacing: 0, weight: "medium" as FontWeight };

const SEMANTIC_CONFIGS: Record<SemanticVariant, { size: FontSize; weight: FontWeight }> = {
  title: { size: "xxl", weight: "semibold" },
  heading: { size: "xl", weight: "semibold" },
  subheading: { size: "lg", weight: "medium" },
  body: { size: "body", weight: "regular" },
  caption: { size: "sm", weight: "regular" },
  label: { size: "base", weight: "medium" },
  // The "uppercase" eyebrow treatment's section-label idiom (uppercase, widely
  // tracked) — see EYEBROW_LETTER_SPACING and the textTransform applied in
  // StyledText below. The default "sentence" treatment overrides these with
  // EYEBROW_SENTENCE.
  eyebrow: { size: "sm", weight: "semibold" },
};

export type TextProps = RNTextProps & {
  /**
   * Font variant - serif (Georgia), sans-serif (Allo), or mono (the
   * platform's system monospace). Host apps swap the families via `setFonts`.
   */
  variant?: FontVariant;
  /**
   * Font weight - light, regular, medium, semibold, bold
   */
  fontWeight?: FontWeight;
  /**
   * Italic. A real italic face when the family has one (an app's `setFonts`
   * `italic` map, or the Newsreader serif preset); otherwise `fontStyle:
   * "italic"` and the platform synthesizes the slant.
   */
  italic?: boolean;
  /**
   * Font size variant
   */
  size?: FontSize;
  /**
   * Semantic variant - automatically sets size and weight
   * Overrides individual size/fontWeight if provided
   */
  semantic?: SemanticVariant;
  /**
   * Text alignment
   */
  align?: TextAlign;
  /**
   * Text which is looked up via i18n.
   */
  tx?: string;
  /**
   * The text to display directly, or as fallback text when `tx` is provided.
   */
  text?: string;
  /**
   * Optional options to pass to i18n. Useful for interpolation
   * as well as explicitly setting locale or translation fallbacks.
   */
  txOptions?: object;
  /**
   * Forwarded ref to the underlying RNText element.
   *
   * Written as `ComponentRef<typeof RNText>` rather than RN 0.88's `TextInstance`
   * alias so the emitted declarations stay valid on RN 0.85/0.86, whose typings
   * do not export that name.
   */
  ref?: Ref<ComponentRef<typeof RNText>>;
};

/**
 * Base Text component with theme and variant support
 * Uses theme colors automatically - text by default
 *
 * Features:
 * - Size variants (xs, sm, base, body, lg, xl, xxl, display)
 * - Semantic variants (title, heading, subheading, body, caption, label, eyebrow)
 * - Text alignment prop
 * - Font weight options (light, regular, medium, semibold, bold) — resolves to
 *   real Allo font files on native, and family + numeric fontWeight on web
 * - Per-size letter-spacing scale (tight on large headings, positive on micro
 *   labels); explicit `style` letterSpacing always wins
 * - Text selection on by default on iOS and web, off by default on Android:
 *   a selectable Android `Text` is focusable-in-touch-mode, so a tap on a label
 *   next to a focused input moved view focus to the label and hid the keyboard.
 *   Pass `selectable` to opt copyable content in (codes, addresses, chat
 *   bubbles); pass `selectable={false}` on every platform for control chrome
 *   such as button labels, tabs, badges, and field labels
 * - numberOfLines and ellipsizeMode support from RN TextProps
 * - Follows the system text size. Text drawn above 18 pt grows less, stopping
 *   at 58 pt as the platforms' own titles do, so a heading keeps whole words
 *   on a line at the largest size; pass `maxFontSizeMultiplier` to choose
 *   another limit (`0` removes it)
 */
export function StyledText(props: TextProps) {
  const {
    tx,
    text,
    txOptions,
    style,
    variant = "sansSerif",
    fontWeight,
    italic,
    size,
    semantic,
    align,
    selectable,
    children,
    ref,
    ...otherProps
  } = props;

  const { theme } = useTheme();
  // Subscribed, not read via getState(), so a `setFonts` call after mount
  // re-renders text instead of leaving stale families on screen. Inside a
  // `LookScope`, the scoped look's fonts.
  const { fontOverrides, serifPreset, sansPreset } = useFontSettings();
  const eyebrowTreatment = useTreatment("eyebrow");

  // Check if there's a color override from parent context (e.g., Button)
  const contextColor = use(TextColorContext);
  const contextTextStyle = use(TextStyleContext);
  const contextSelectable = use(TextSelectabilityContext);
  // Read at render time (not module load) so tests can flip `Platform.OS`.
  const platformDefaultSelectable = Platform.OS !== "android";
  const resolvedSelectable = selectable ?? contextSelectable ?? platformDefaultSelectable;

  // Use context color if provided, otherwise use theme default
  const color = contextColor ?? theme.colors.text;

  // If semantic variant is provided, use its config
  const semanticConfig = semantic ? SEMANTIC_CONFIGS[semantic] : undefined;
  const finalSize = semanticConfig?.size ?? size ?? "body";
  const sentenceEyebrow = semantic === "eyebrow" && eyebrowTreatment === "sentence";
  const finalFontWeight = sentenceEyebrow
    ? EYEBROW_SENTENCE.weight
    : semanticConfig?.weight ?? fontWeight ?? "regular";

  // Get font family (+ numeric fontWeight under the web "numeric" strategy)
  // based on variant and weight. Host apps replace the package's bundled
  // faces via `setFonts`; resolution — including the per-group merge and the
  // numeric-vs-family weight strategy — lives in `resolveFontStyle`
  // (constants/fonts.ts), shared with the control components' `useFontStyle`.
  const { fontFamily, fontWeight: resolvedFontWeight, fontStyle } = resolveFontStyle(
    fontOverrides,
    variant,
    finalFontWeight,
    { italic, serifPreset, sansPreset },
  );

  // Get fontSize and lineHeight from size variant
  const fontSize = sentenceEyebrow ? EYEBROW_SENTENCE.fontSize : FONT_SIZES[finalSize];
  const lineHeight = sentenceEyebrow ? EYEBROW_SENTENCE.lineHeight : LINE_HEIGHTS[finalSize];
  const letterSpacing = sentenceEyebrow
    ? EYEBROW_SENTENCE.letterSpacing
    : semantic === "eyebrow"
      ? EYEBROW_LETTER_SPACING
      : LETTER_SPACING[finalSize];

  // If style overrides fontSize without lineHeight, drop the preset lineHeight
  // so RN uses its default (avoids clipping text with a mismatched lineHeight)
  const flatStyle = style ? StyleSheet.flatten(style as any) : undefined;
  const styleHasFontSize = flatStyle && "fontSize" in flatStyle;
  const styleHasLineHeight = flatStyle && "lineHeight" in flatStyle;
  const resolvedLineHeight = styleHasFontSize && !styleHasLineHeight ? undefined : lineHeight;
  const flattenedContextTextStyle = contextTextStyle
    ? StyleSheet.flatten(contextTextStyle)
    : undefined;
  const resolvedContextTextStyle =
    flattenedContextTextStyle && styleHasFontSize && !styleHasLineHeight
      ? { ...flattenedContextTextStyle, lineHeight: undefined }
      : contextTextStyle;

  // The size actually drawn decides how far the text may grow: `style` wins
  // over a parent's context style, which wins over the size preset.
  const drawnFontSize =
    (styleHasFontSize ? flatStyle.fontSize : flattenedContextTextStyle?.fontSize) ?? fontSize;
  const maxFontScale =
    Platform.OS !== "web" && typeof drawnFontSize === "number" ? maxFontScaleFor(drawnFontSize) : undefined;

  const i18nText = translateText(tx, text, txOptions);
  const content = i18nText || children;

  return (
    <RNText
      ref={ref}
      style={[
        {
          color,
          fontFamily,
          fontSize,
          ...(resolvedFontWeight !== undefined && { fontWeight: resolvedFontWeight }),
          ...(fontStyle !== undefined && { fontStyle }),
          ...(resolvedLineHeight !== undefined && { lineHeight: resolvedLineHeight }),
          userSelect: resolvedSelectable ? "auto" : "none",
          ...(letterSpacing !== undefined && { letterSpacing }),
          ...(align && { textAlign: align }),
          ...(semantic === "eyebrow" && !sentenceEyebrow && { textTransform: "uppercase" }),
        },
        resolvedContextTextStyle,
        style,
      ]}
      selectable={resolvedSelectable}
      // Before the spread: a caller's own `maxFontSizeMultiplier` wins (0 removes the cap).
      {...(maxFontScale !== undefined && { maxFontSizeMultiplier: maxFontScale })}
      {...otherProps}
    >
      {content}
    </RNText>
  );
}

/**
 * Serif Text Component
 * Uses the serif font family (Georgia)
 */
export function SerifText(props: TextProps) {
  return <StyledText {...props} variant="serif" />;
}

/**
 * Sans-Serif Text Component
 * Uses the sans-serif font family (Allo)
 */
export function SansSerifText(props: TextProps) {
  return <StyledText {...props} variant="sansSerif" />;
}

/**
 * Mono Text Component
 * Uses the monospace font family (the platform's system monospace by
 * default; host apps swap in their own via `setFonts`) — for code, IDs,
 * and tabular figures
 */
export function MonoText(props: TextProps) {
  return <StyledText {...props} variant="mono" />;
}

/**
 * Serif Bold Text Component
 * Uses the serif font family — Georgia's only shipped weight is regular
 */
export function SerifBoldText(props: TextProps) {
  return <StyledText {...props} variant="serif" fontWeight="regular" />;
}

/**
 * Sans-Serif Bold Text Component
 * Uses the sans-serif font family at semibold weight (Allo 600)
 */
export function SansSerifBoldText(props: TextProps) {
  return <StyledText {...props} variant="sansSerif" fontWeight="semibold" />;
}

/**
 * Display Text Component
 * Uses the serif font family (Georgia) at display size — for hero text and
 * splash screens
 */
export function DisplayText(props: TextProps) {
  return <StyledText {...props} variant="serif" size="display" />;
}

// Export convenience components for semantic variants

/**
 * Title Text - Large semibold text for page titles
 */
export function TitleText(props: TextProps) {
  return <StyledText {...props} semantic="title" />;
}

/**
 * Heading Text - Section heading text
 */
export function HeadingText(props: TextProps) {
  return <StyledText {...props} semantic="heading" />;
}

/**
 * Subheading Text - Subsection heading text
 */
export function SubheadingText(props: TextProps) {
  return <StyledText {...props} semantic="subheading" />;
}

/**
 * Body Text - Default text for paragraphs and content
 */
export function BodyText(props: TextProps) {
  return <StyledText {...props} semantic="body" />;
}

/**
 * Caption Text - Small text for captions and secondary content
 */
export function CaptionText(props: TextProps) {
  return <StyledText {...props} semantic="caption" />;
}

/**
 * Label Text - Medium weight text for form labels
 */
export function LabelText(props: TextProps) {
  return <StyledText {...props} semantic="label" />;
}

/**
 * Eyebrow Text - Small label on the data it names: a stat's label, a list
 * group's title. Not a kicker above a heading. The `eyebrow` treatment picks
 * the form: "sentence" (default) is 13 medium, as written, no tracking;
 * "uppercase" is 12 semibold, UPPERCASE, +0.08em. Consumed by StatCard,
 * ItemGroup and UploadQueue.
 */
export function EyebrowText(props: TextProps) {
  return <StyledText {...props} semantic="eyebrow" />;
}
