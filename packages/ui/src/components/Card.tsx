import React, { createContext, use } from "react";
import {
  View,
  Pressable,
  StyleSheet,
  ViewStyle,
  TextStyle,
  StyleProp,
  Platform,
  Animated,
  type AccessibilityProps,
  type ViewProps,
} from "react-native";
import { StyledText, TextProps } from "./StyledText";
import { useTheme } from "../hooks/useTheme";
import { useShape } from "../hooks/useShape";
import { useLitSurface } from "../hooks/useLitSurface";
import { useScalePress } from "../hooks/useScalePress";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { spacing } from "../constants/spacing";
import { interaction } from "../constants/interaction";
import { createThemedStyles } from "../lib/themedStyles";
import type { Theme } from "../constants/colors";

/**
 * Card Component
 *
 * A themed container component with header, content, and footer sections.
 * Follows shadcn/ui patterns with consistent styling and theme integration.
 *
 * Use a Card for one item in a collection (a feed entry, a grid tile, a
 * carousel slide) or for a single tappable object. It is not a layout box:
 * don't wrap a screen section, a form, or a group of rows in one (use
 * `ItemGroup`, `SectionHeader`, or a `Separator`), and never nest Cards. The
 * parts pad `spacing.cardPadding`, so a Card inside a padded box doubles the
 * inset.
 *
 * Usage:
 * ```tsx
 * <Card>
 *   <CardHeader>
 *     <CardTitle>Lisbon in May</CardTitle>
 *     <CardDescription>May 12 to 19, 4 travelers</CardDescription>
 *   </CardHeader>
 *   <CardContent>
 *     <BodyText>Flights and the hotel are booked. Two days still have no plans.</BodyText>
 *   </CardContent>
 *   <CardFooter>
 *     <Button preset="outline" onPress={() => openTrip(trip.id)} text="Open trip" />
 *   </CardFooter>
 * </Card>
 * ```
 */

const CardContext = createContext<{ theme: Theme; styles: ReturnType<typeof createCardStyles> } | null>(null);

function useCardContext() {
  const ctx = use(CardContext);
  // useTheme must run unconditionally (Rules of Hooks); themedStyles is a
  // plain function, so the `??` keeps the fallback styles lazy.
  const { theme } = useTheme();
  // Fallback for standalone usage without a Card parent.
  return ctx ?? { theme, styles: themedStyles(theme) };
}

/**
 * The standard accessibility props (`accessible`, `accessibilityLabel`,
 * `accessibilityHint`, `accessibilityRole`, `accessibilityState`, `role`,
 * `aria-*`, ...), `testID` and `onAccessibilityAction`. They go on the card's
 * root: the `View`, or the `Pressable` of a pressable card.
 */
export interface CardProps extends AccessibilityProps, Pick<ViewProps, "testID" | "onAccessibilityAction"> {
  /** Card contents */
  children?: React.ReactNode;
  /** Custom style override */
  style?: StyleProp<ViewStyle>;
  /** Visual variant */
  variant?: "default" | "outline" | "ghost";
  /** Make card pressable with scale animation */
  onPress?: () => void;
  /** Whether the card is disabled (only relevant when onPress is set) */
  disabled?: boolean;
}

function Card({
  children,
  style: styleOverride,
  variant = "default",
  onPress,
  disabled,
  accessibilityRole,
  accessibilityState,
  ...rootProps
}: CardProps) {
  const { theme, getShadowStyle, getFocusRingStyle } = useTheme();
  const styles = themedStyles(theme);
  // `subtle` follows the `elevation` treatment: "hairline" (default) is a 1px
  // light shadow and none in dark, so the `cardDefault` 1px `border` below is
  // what draws the card's edge there; "layered" is the dual-layer shadow.
  const shadowStyle = getShadowStyle("subtle");
  // `surface: "lit"`: accent light across the top. Its dark top highlight joins
  // a shadow the elevation treatment draws rather than replacing it.
  const lit = useLitSurface("card");
  const litStyle =
    lit?.boxShadow && shadowStyle.boxShadow
      ? { ...lit, boxShadow: `${lit.boxShadow as string}, ${shadowStyle.boxShadow as string}` }
      : lit;
  // Host-app `setShape({ card })`, on the surface and on the pressable ring wrapper.
  const cardRadius = useShape("card")?.borderRadius ?? spacing.radiusLg;
  const ctx = { theme, styles };
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !onPress || !!disabled,
    scaleTo: 0.98,
  });
  const focus = useFocusVisible();

  // A pressable card's root is its Pressable, which carries the root props;
  // a static card's root is the surface View.
  const cardContent = (
    <View
      {...(onPress ? undefined : { ...rootProps, accessibilityRole, accessibilityState })}
      style={[
        styles.card,
        { borderRadius: cardRadius },
        variant === "default" && styles.cardDefault,
        variant === "default" && shadowStyle,
        variant === "default" && litStyle,
        variant === "outline" && styles.cardOutline,
        variant === "ghost" && styles.cardGhost,
        styleOverride,
      ]}
    >
      {children}
    </View>
  );

  if (onPress) {
    return (
      <CardContext.Provider value={ctx}>
        <Pressable
          {...rootProps}
          onPress={onPress}
          disabled={disabled}
          accessibilityRole={accessibilityRole ?? "button"}
          accessibilityState={{ ...accessibilityState, disabled: !!disabled }}
          {...pressHandlers}
          onFocus={focus.onFocus}
          onBlur={focus.onBlur}
          style={({ pressed }) => [
            // The ring is a box shadow on this wrapper, so it needs the card's
            // radius; the browser outline is off because the ring replaces it.
            { borderRadius: cardRadius },
            Platform.OS === "web" && { cursor: "pointer" as any, outlineStyle: "none" as any },
            pressed && { opacity: interaction.pressedOpacity },
            focus.focused && !disabled && getFocusRingStyle(),
          ]}
        >
          <Animated.View style={scaleStyle}>
            {cardContent}
          </Animated.View>
        </Pressable>
      </CardContext.Provider>
    );
  }

  return (
    <CardContext.Provider value={ctx}>
      {cardContent}
    </CardContext.Provider>
  );
}

export interface CardHeaderProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** True when `style` sets any of `properties`. */
function sets(style: ViewStyle | undefined, ...properties: (keyof ViewStyle)[]): boolean {
  return !!style && properties.some((property) => style[property] != null);
}

/** Every style property that pads an edge of a box. */
const PADDING_PROPERTIES: (keyof ViewStyle)[] = [
  "padding",
  "paddingVertical",
  "paddingHorizontal",
  "paddingTop",
  "paddingBottom",
  "paddingLeft",
  "paddingRight",
  "paddingStart",
  "paddingEnd",
  "paddingBlock",
  "paddingBlockStart",
  "paddingBlockEnd",
  "paddingInline",
  "paddingInlineStart",
  "paddingInlineEnd",
];

function CardHeader({ children, style: styleOverride }: CardHeaderProps) {
  const { styles } = useCardContext();
  const own = Platform.OS === "web" ? (StyleSheet.flatten(styleOverride) as ViewStyle | undefined) : undefined;

  // iOS and Android: `padding` under `paddingBottom`, the composition the
  // header has always had. Native resolves the two by property, whatever
  // order or sheet they come in, so nothing races there, and every caller
  // style (an `undefined` or `null` edge included) resolves as it always did.
  //
  // Web takes the same composition for a caller style that holds a `null`
  // padding. `null` unsets a property for react-native-web, and the edge then
  // falls back to the header's `padding`; only the shorthand can be that
  // fallback.
  if (Platform.OS !== "web" || PADDING_PROPERTIES.some((property) => own?.[property] === null)) {
    return (
      <View style={[styles.header, styles.headerAll, styles.headerBottom, styleOverride]}>
        {children}
      </View>
    );
  }

  // Web: one longhand per edge (see `createCardStyles`). A longhand beats a
  // shorthand, so a caller's `padding` or `paddingVertical` would no longer
  // reach the top and sides as it did over the header's own `padding`: each
  // edge the caller's shorthand covers is left to it.
  const all = sets(own, "padding");

  return (
    <View
      style={[
        styles.header,
        styles.headerBottom,
        !all && !sets(own, "paddingVertical", "paddingBlock", "paddingBlockStart") && styles.headerTop,
        !all && !sets(own, "paddingInline") && styles.headerSides,
        styleOverride,
      ]}
    >
      {children}
    </View>
  );
}

export interface CardContentProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

function CardContent({ children, style: styleOverride }: CardContentProps) {
  const { styles } = useCardContext();

  return (
    <View style={[styles.content, styleOverride]}>
      {children}
    </View>
  );
}

export interface CardFooterProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

function CardFooter({ children, style: styleOverride }: CardFooterProps) {
  const { styles } = useCardContext();

  return (
    <View style={[styles.footer, styleOverride]}>
      {children}
    </View>
  );
}

export interface CardTitleProps extends Omit<TextProps, "style"> {
  children?: React.ReactNode;
  style?: StyleProp<TextStyle>;
}

function CardTitle({ children, style: styleOverride, ...props }: CardTitleProps) {
  const { theme, styles } = useCardContext();

  return (
    <StyledText
      fontWeight="semibold"
      {...props}
      style={[styles.title, { color: theme.colors.text }, styleOverride]}
    >
      {children}
    </StyledText>
  );
}

export interface CardDescriptionProps extends Omit<TextProps, "style"> {
  children?: React.ReactNode;
  style?: StyleProp<TextStyle>;
}

function CardDescription({ children, style: styleOverride, ...props }: CardDescriptionProps) {
  const { theme, styles } = useCardContext();

  return (
    <StyledText
      {...props}
      style={[styles.description, { color: theme.colors.textDim }, styleOverride]}
    >
      {children}
    </StyledText>
  );
}

const createCardStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      borderRadius: spacing.radiusLg,
    } as ViewStyle,
    cardDefault: {
      backgroundColor: theme.colors.card,
      borderWidth: 1,
      borderColor: theme.colors.border,
    } as ViewStyle,
    cardOutline: {
      backgroundColor: "transparent",
      borderWidth: 1,
      borderColor: theme.colors.border,
    } as ViewStyle,
    cardGhost: {
      backgroundColor: "transparent",
    } as ViewStyle,
    // The header's padding, one edge to a style (`CardHeader` composes
    // them). On web it is three longhands, never `padding` with
    // `paddingBottom` over it: on a server-rendered page a shorthand and its
    // longhand are two rules that can reach the browser in two sheets, and
    // then the shorthand won, so the gap under the header was `cardPadding`
    // until the server had rendered a page that used a Card (#257). The top
    // and sides are their own styles so `CardHeader` can leave an edge to a
    // caller's shorthand. Native keeps `headerAll` under `headerBottom`.
    header: {
      gap: spacing.xs,
    } as ViewStyle,
    headerAll: {
      padding: spacing.cardPadding,
    } as ViewStyle,
    headerBottom: {
      paddingBottom: spacing.xs,
    } as ViewStyle,
    headerTop: {
      paddingTop: spacing.cardPadding,
    } as ViewStyle,
    headerSides: {
      paddingHorizontal: spacing.cardPadding,
    } as ViewStyle,
    content: {
      paddingHorizontal: spacing.cardPadding,
      paddingBottom: spacing.cardPadding,
    } as ViewStyle,
    footer: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: spacing.cardPadding,
      paddingBottom: spacing.cardPadding,
      paddingTop: 0,
    } as ViewStyle,
    title: {
      fontSize: 16,
      lineHeight: 22,
      letterSpacing: 0,
    } as TextStyle,
    description: {
      fontSize: 14,
      lineHeight: 20,
    } as TextStyle,
  });

const themedStyles = /*#__PURE__*/ createThemedStyles(createCardStyles);

export { Card, CardHeader, CardContent, CardFooter, CardTitle, CardDescription };
