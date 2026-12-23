import React, { ComponentType, use, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  PressableProps,
  PressableStateCallbackType,
  LayoutChangeEvent,
  DimensionValue,
  StyleProp,
  TextStyle,
  ViewStyle,
  StyleSheet,
  View,
  Platform,
  ActivityIndicator,
  Animated,
} from "react-native";
import { spacing } from "../constants/spacing";
import { interaction } from "../constants/interaction";
import { StyledText, TextProps } from "./StyledText";
import { Icon, type IconProps } from "./Icon";
import { TextColorContext, TextSelectabilityContext, TextStyleContext } from "./StyledText.context";
import type { Theme } from "../constants/colors";
import { palette } from "../constants/colors";
import { useTheme } from "../hooks/useTheme";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { useFontStyle } from "../hooks/useFontStyle";
import { useScalePress } from "../hooks/useScalePress";
import { useShape } from "../hooks/useShape";
import { createThemedStyles } from "../lib/themedStyles";
import { stateSurfaceProps } from "../lib/stateSurface";
import { busyState, webBusy } from "../lib/busyState";
import { composeRefs } from "../lib/composeRefs";
import { getWebHitInsets, verticalSlopFor, WebHitTarget } from "../lib/webHitTarget";
import { isSizedByParent } from "../lib/parentAlignment";

/**
 * Button variants
 */
type Presets = "default" | "outline" | "ghost" | "link" | "destructive" | "secondary";

/**
 * Button size variants
 */
export type ButtonSize = "sm" | "md" | "lg";

const SIZE_CONFIGS: Record<ButtonSize, { paddingVertical: number; paddingHorizontal: number; fontSize: number; height: number }> = {
  sm: {
    paddingVertical: spacing.xxs,
    paddingHorizontal: 10,
    fontSize: 12,
    height: 28,
  },
  md: {
    paddingVertical: spacing.xs,
    paddingHorizontal: 12,
    fontSize: 14,
    height: 32,
  },
  lg: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    height: 40,
  },
};

/** Visible height of each `ButtonSize`, in points (`IconButton` draws its square from it). */
export const buttonHeights: Record<ButtonSize, number> = {
  sm: SIZE_CONFIGS.sm.height,
  md: SIZE_CONFIGS.md.height,
  lg: SIZE_CONFIGS.lg.height,
};

/** `outline` border. The web hit extender adds it back (see `WebHitTarget`). */
const OUTLINE_BORDER_WIDTH = 1;

/**
 * Native default `hitSlop`: vertical only, matching `getWebHitInsets` so two
 * buttons in an 8 pt gap row never share a hit region sideways.
 */
const getNativeHitSlop = (sizeConfig: { height: number }) => {
  const slop = verticalSlopFor(sizeConfig.height);
  return slop > 0 ? { top: slop, bottom: slop, left: 0, right: 0 } : undefined;
};

function isIconOnlyNode(node: React.ReactNode): boolean {
  if (node == null || typeof node === "boolean") return true;
  if (Array.isArray(node)) return node.every(isIconOnlyNode);
  if (React.isValidElement(node)) {
    if (node.type === React.Fragment) {
      return isIconOnlyNode((node.props as { children?: React.ReactNode }).children);
    }
    return node.type === ButtonIcon || node.type === Icon;
  }
  return false;
}

function isIconOnlyButton({
  tx,
  text,
  children,
  LeftAccessory,
  RightAccessory,
}: Pick<ButtonProps, "tx" | "text" | "children" | "LeftAccessory" | "RightAccessory">): boolean {
  if (tx || text) return false;
  const hasChildContent = React.Children.toArray(children).length > 0;
  if (!hasChildContent) return !!(LeftAccessory || RightAccessory);
  return isIconOnlyNode(children);
}

export type ButtonAccessoryStyle = {
  margin?: DimensionValue;
  marginHorizontal?: DimensionValue;
  marginVertical?: DimensionValue;
  marginTop?: DimensionValue;
  marginRight?: DimensionValue;
  marginBottom?: DimensionValue;
  marginLeft?: DimensionValue;
  marginStart?: DimensionValue;
  marginEnd?: DimensionValue;
};

export interface ButtonAccessoryProps {
  style: ButtonAccessoryStyle;
  pressableState: PressableStateCallbackType;
  disabled?: boolean;
}

export interface ButtonProps extends PressableProps {
  /**
   * Reaches the underlying `Pressable`. React 19 passes `ref` as a prop; the
   * button composes it with its own host ref (web `aria-disabled`), so
   * `asChild` slots and consumers keep theirs.
   */
  ref?: React.Ref<React.ComponentRef<typeof Pressable>>;
  /**
   * Text which is looked up via i18n.
   */
  tx?: TextProps["tx"];
  /**
   * The text to display directly, or as fallback text when `tx` is provided.
   */
  text?: TextProps["text"];
  /**
   * Optional options to pass to i18n.
   */
  txOptions?: TextProps["txOptions"];
  /**
   * An optional style override useful for margin and layout.
   */
  style?: StyleProp<ViewStyle>;
  /**
   * An optional style override for the "pressed" state.
   */
  pressedStyle?: StyleProp<ViewStyle>;
  /**
   * An optional style override for the button text.
   */
  textStyle?: StyleProp<TextStyle>;
  /**
   * An optional style override for the button text when in the "pressed" state.
   */
  pressedTextStyle?: StyleProp<TextStyle>;
  /**
   * An optional style override for the button text when in the "disabled" state.
   * Pair its `color` with a `disabledStyle` fill. A loading button is disabled,
   * so its spinner takes this `color` too (`textStyle`'s wins, as on the label),
   * also when the label is composed from children.
   */
  disabledTextStyle?: StyleProp<TextStyle>;
  /**
   * One of the different types of button presets.
   * @default "default"
   */
  preset?: Presets;
  /**
   * Size variant
   * @default "md"
   */
  size?: ButtonSize;
  /**
   * An optional component to render on the right side of the text.
   */
  RightAccessory?: ComponentType<ButtonAccessoryProps>;
  /**
   * An optional component to render on the left side of the text.
   */
  LeftAccessory?: ComponentType<ButtonAccessoryProps>;
  /**
   * Children components.
   */
  children?: React.ReactNode;
  /**
   * Blocks presses: no `onPress`, no scale, no haptic, dimmed, and out of the
   * web tab order. To announce and dim a button that must stay pressable so
   * the press can say why the action is unavailable ("Add a title first"),
   * pass `aria-disabled` (or `accessibilityState={{ disabled: true }}`)
   * instead — ARIA's contract: announced as disabled, still focusable, still
   * fires `onPress`.
   */
  disabled?: boolean;
  /**
   * An optional style override for the disabled state
   */
  disabledStyle?: StyleProp<ViewStyle>;
  /**
   * Haptic on press-in. Omit it to follow the provider-level `haptics` setting
   * (a light tap only under `"all"`); `true` always taps, `false` never does.
   */
  haptic?: boolean;
  /**
   * Whether to show shadow.
   * @default true for the `default` preset, `false` for every other preset.
   */
  withShadow?: boolean;
  /**
   * Whether button is loading (shows spinner, in the color of the label)
   */
  loading?: boolean;
  /**
   * Whether button should take full width of container
   */
  fullWidth?: boolean;
  /**
   * Reserve a real 44 pt (`spacing.touchTarget`) touch target on the root
   * `Pressable` and centre the drawn 28 / 32 / 40 pt surface inside it, with
   * no negative margins. Icon-only buttons (`IconButton`, or a `Button` whose
   * content is only icons) also reserve 44 pt of width unless `fullWidth`.
   *
   * Under React Native's New Architecture (Fabric), touches outside a parent's
   * bounds never reach descendants, so default `hitSlop` is lost when a small
   * button sits in a row no taller than the button itself. Turn this on (or
   * give the row `minHeight: spacing.touchTarget`) to keep a real 44 pt target.
   *
   * When on, default native `hitSlop` and the default web `WebHitTarget`
   * extender are suppressed so the two mechanisms do not stack (an explicit
   * `hitSlop` prop is still honoured). Because the root `Pressable` is 44 pt
   * tall, `asChild` popovers, menus, and tooltips anchor to the 44 pt root box
   * rather than the inner drawn edge.
   * @default false
   */
  minTouchTarget?: boolean;
}

/**
 * Enhanced Button Component
 *
 * Features:
 * - 6 variants (default, outline, ghost, link, destructive, secondary)
 * - 3 sizes (sm, md, lg)
 * - Loading state with spinner
 * - Full width option
 * - Shadow support
 * - Automatic text contrast calculation
 * - Accessory components (left/right)
 *
 * Usage:
 * ```tsx
 * // Simplest path: a sentence-case label that names the action, via `text`
 * <Button onPress={save} text="Save changes" />
 *
 * // Different variants
 * <Button preset="outline" onPress={cancel} text="Cancel" />
 * <Button preset="ghost" onPress={skip} text="Skip for now" />
 * <Button preset="destructive" onPress={confirmDelete} text="Delete note" />
 *
 * // Different sizes
 * <Button size="sm" onPress={edit} text="Edit" />
 * <Button size="lg" onPress={next} text="Continue" />
 *
 * // Loading state: the spinner shows the wait, the label stays the action
 * <Button loading onPress={save} text="Save changes" />
 *
 * // Full width
 * <Button fullWidth onPress={signIn} text="Sign in" />
 *
 * // Composed content: icon + label via subcomponents
 * <Button onPress={retry}>
 *   <Button.Icon name="rotate-ccw" />
 *   <Button.Text>Try again</Button.Text>
 * </Button>
 * ```
 */
function ButtonRoot(props: ButtonProps) {
  const {
    tx,
    text,
    txOptions,
    style: styleOverride,
    pressedStyle: pressedStyleOverride,
    textStyle: textStyleOverride,
    pressedTextStyle: pressedTextStyleOverride,
    disabledTextStyle: disabledTextStyleOverride,
    children,
    RightAccessory,
    LeftAccessory,
    disabled,
    disabledStyle: disabledStyleOverride,
    withShadow: withShadowProp,
    haptic,
    preset = "default",
    size = "md",
    loading = false,
    fullWidth = false,
    minTouchTarget = false,
    onFocus,
    onBlur,
    onPressIn,
    onPressOut,
    accessibilityState,
    "aria-disabled": ariaDisabled,
    ref: forwardedRef,
    ...rest
  } = props;

  const { theme, getContrastingColor, getFocusRingStyle, getShadowStyle } = useTheme();
  const styles = themedStyles(theme)[size];
  const shadowStyle = getShadowStyle("subtle");
  const sizeConfig = SIZE_CONFIGS[size];
  // Host-app shape overrides (radius, default-preset shadow) — see `setShape`.
  const buttonShape = useShape("button");
  // Filled (`default`) buttons float by default; ghost/outline/link stay flat
  // (transparent background reads oddly with a shadow), and destructive/secondary
  // keep the old opt-in behavior. Precedence: the per-instance `withShadow`
  // prop, then the host app's `setShape` flag, then the preset default.
  const withShadow = withShadowProp
    ?? (preset === "default" ? buttonShape?.withShadow ?? true : false);
  const focusRingStyle = getFocusRingStyle();

  // Label typography resolves through the theme store so `setFonts` re-skins
  // button labels along with everything else. Provided via TextStyleContext
  // (after the static size styles) so nested Button.Text / StyledText children
  // inherit it too, exactly like the previous hardcoded family did.
  const labelFontStyle = useFontStyle("medium");
  const labelTextStyle = useMemo(
    () => [styles.text, { fontFamily: labelFontStyle.fontFamily, fontWeight: labelFontStyle.fontWeight } as TextStyle],
    [styles.text, labelFontStyle.fontFamily, labelFontStyle.fontWeight],
  );

  // Pre-compute background color for contrast calculation
  // Always flatten to handle both array styles (from Slot) and RegisteredStyle
  const flattenedStyle = styleOverride ? StyleSheet.flatten(styleOverride) : undefined;
  const customBgColor = flattenedStyle?.backgroundColor;

  // Calculate background color for each preset
  let backgroundColor: string;
  if (customBgColor && typeof customBgColor === "string") {
    backgroundColor = customBgColor;
  } else if (preset === "default") {
    backgroundColor = theme.colors.primary;
  } else if (preset === "secondary") {
    backgroundColor = theme.colors.secondary;
  } else if (preset === "destructive") {
    backgroundColor = theme.colors.destructive;
  } else if (preset === "outline" || preset === "ghost" || preset === "link") {
    backgroundColor = "transparent";
  } else {
    backgroundColor = theme.colors.primary;
  }

  // Determine text color per preset for readable contrast
  const textColor =
    preset === "outline"
      ? theme.colors.foreground
      : preset === "ghost"
        ? theme.colors.text
        : preset === "link"
          ? theme.colors.link
          : preset === "default"
            ? theme.colors.primaryForeground
            : preset === "secondary"
              ? theme.colors.secondaryForeground
              : getContrastingColor(backgroundColor, palette.white, palette.black);

  const [restingWidth, setRestingWidth] = useState<number>();
  // Two kinds of disabled. `pressBlocked` (the `disabled` prop, or loading)
  // swallows presses. `isDisabled` is what is ANNOUNCED and drawn: that, or a
  // consumer `aria-disabled` / `accessibilityState.disabled`, which keeps the
  // button focusable and pressable so the press can explain itself.
  const pressBlocked = !!disabled || loading;
  // Web only: see `lib/webHitTarget`. Native keeps `hitSlop` on the Pressable.
  // When `minTouchTarget` is on, the root Pressable already reserves 44pt in
  // layout on every platform, so skip the default extender unless the caller
  // passed an explicit `hitSlop`.
  const webHitInsets =
    Platform.OS === "web" && (!minTouchTarget || rest.hitSlop != null)
      ? getWebHitInsets(rest.hitSlop, sizeConfig.height)
      : null;
  const hitBorder = preset === "outline" ? OUTLINE_BORDER_WIDTH : 0;
  const iconOnly =
    minTouchTarget &&
    !fullWidth &&
    isIconOnlyButton({ tx, text, children, LeftAccessory, RightAccessory });
  // Placement in the parent. A default button is as wide as its content, and
  // it follows the parent's `alignItems` when that is `center` or `flex-end`.
  // Yoga cannot do both from one node: `alignSelf: "flex-start"` ignores the
  // parent, `auto` stretches the button across a default (stretch) column, and
  // `width: "fit-content"` is parsed but laid out like `auto`. So the root is a
  // layout-only View that takes the parent's alignment (spanning a stretch
  // column invisibly, shrinking to the button otherwise) with the Pressable at
  // its start. With `fullWidth`, an explicit `style.alignSelf` or a style that
  // is measured against the parent (see `isSizedByParent`) the wrapper is
  // `display: "contents"` and the Pressable is laid out as a direct child.
  const explicitAlignSelf = fullWidth ? "stretch" : (flattenedStyle?.alignSelf as ViewStyle["alignSelf"]);
  const alignWrapperStyle: ViewStyle | undefined =
    explicitAlignSelf || isSizedByParent(flattenedStyle) ? { display: "contents" } : undefined;
  const pressableStyle: ViewStyle = {
    alignSelf: explicitAlignSelf ?? "flex-start",
    ...(minTouchTarget && {
      minHeight: spacing.touchTarget,
      justifyContent: "center",
      ...(iconOnly && {
        minWidth: spacing.touchTarget,
        alignItems: "center",
      }),
    }),
  };
  const isDisabled = pressBlocked || (ariaDisabled ?? accessibilityState?.disabled) === true;
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!isDisabled,
    haptic: haptic ?? "setting",
    scaleTo: preset === "link" ? 1 : interaction.pressedScale,
  });

  const { focused, onFocus: showFocusRing, onBlur: hideFocusRing } = useFocusVisible({ onFocus, onBlur });
  // An announce-only disabled button is still focusable: show its ring.
  const showsFocusRing = focused && !pressBlocked;

  // Web: react-native-web's Pressable writes `aria-disabled` from its own
  // `disabled` prop, overwriting a consumer's, and a `<button aria-disabled>`
  // built from props also gets the native `disabled` attribute (no clicks, no
  // focus). So the announced-but-pressable state is set on the host node
  // itself, after mount — on a server-rendered page it appears at hydration.
  // When presses are blocked RNW owns the attribute and this stays out.
  type DomLike = { setAttribute?: (n: string, v: string) => void; removeAttribute?: (n: string) => void };
  const hostRef = useRef<React.ComponentRef<typeof Pressable> | null>(null);
  const pressBlockedRef = useRef(pressBlocked);
  pressBlockedRef.current = pressBlocked;
  const announceOnly = isDisabled && !pressBlocked;
  useLayoutEffect(() => {
    if (Platform.OS !== "web" || !announceOnly) return;
    const node = hostRef.current as unknown as DomLike | null;
    if (!node?.setAttribute) return;
    node.setAttribute("aria-disabled", "true");
    return () => {
      if (!pressBlockedRef.current) node.removeAttribute?.("aria-disabled");
    };
  }, [announceOnly]);
  const composedRef = useMemo(() => composeRefs(hostRef, forwardedRef), [forwardedRef]);

  const handlePressIn: PressableProps["onPressIn"] = (event) => {
    pressHandlers.onPressIn();
    onPressIn?.(event);
  };

  const handlePressOut: PressableProps["onPressOut"] = (event) => {
    pressHandlers.onPressOut();
    onPressOut?.(event);
  };

  // The resting width is only read while `loading`, to keep the button from
  // resizing when its label changes under the spinner (the label stays
  // mounted at opacity 0, so an unchanged label already keeps the width). A
  // button that is never given a `loading` prop can't enter that state, so it
  // skips the layout callback and the extra render it caused on every mount.
  const measuresRestingWidth = props.loading !== undefined && !fullWidth;
  const handleButtonLayout = useCallback((event: LayoutChangeEvent) => {
    if (loading || fullWidth) return;

    const nextWidth = event.nativeEvent.layout.width;
    if (nextWidth <= 0) return;

    setRestingWidth((currentWidth) => {
      if (currentWidth !== undefined && Math.abs(currentWidth - nextWidth) < 0.5) {
        return currentWidth;
      }

      return nextWidth;
    });
  }, [fullWidth, loading]);

  // The label's style and, while loading, the color of the spinner that stands
  // in for it: one source, so the two cannot differ.
  const getLabelStyle = (pressed: boolean): StyleProp<TextStyle> => [
    labelTextStyle,
    pressed && styles.pressedText,
    pressed && pressedTextStyleOverride,
    isDisabled && disabledTextStyleOverride,
    textStyleOverride,
  ];

  return (
    <TextColorContext.Provider value={textColor}>
      <TextSelectabilityContext.Provider value={false}>
        <TextStyleContext.Provider value={labelTextStyle}>
          <View style={alignWrapperStyle}>
            <Pressable
              ref={composedRef}
              accessibilityRole="button"
              accessibilityState={{
                ...accessibilityState,
                disabled: !!isDisabled,
                busy: busyState(loading, rest.accessibilityLabel ?? rest["aria-label"]),
              }}
              {...webBusy(loading)}
              {...rest}
              onPressIn={handlePressIn}
              onPressOut={handlePressOut}
              onFocus={showFocusRing}
              onBlur={hideFocusRing}
              // The ring is drawn on the surface inside, so the browser's own
              // outline here would be a second one.
              style={Platform.OS === "web" && showsFocusRing ? { ...pressableStyle, outlineStyle: "none" as any } : pressableStyle}
              hitSlop={rest.hitSlop ?? (Platform.OS === "web" || minTouchTarget ? undefined : getNativeHitSlop(sizeConfig))}
              // Never `false`: RN's Pressable would overwrite a consumer
              // `accessibilityState.disabled` with it.
              disabled={pressBlocked || undefined}
            >
              {(state) => (
                <Animated.View style={scaleStyle}>
                  <View
                    // Android: fixed native tree across disabled/pressed/loading
                    // flips (see `stateSurfaceProps`).
                    {...stateSurfaceProps()}
                    style={[
                      styles.button,
                      // Host-app radius override (see `setShape`). Sits right
                      // after the static radius so presets, state styles, and —
                      // critically — the caller `style` spread below still win.
                      buttonShape?.borderRadius !== undefined && { borderRadius: buttonShape.borderRadius },
                      preset === "default" && styles.buttonDefault,
                      preset === "outline" && styles.buttonOutline,
                      preset === "ghost" && styles.buttonGhost,
                      preset === "link" && styles.buttonLink,
                      preset === "destructive" && styles.buttonDestructive,
                      preset === "secondary" && styles.buttonSecondary,
                      fullWidth && styles.fullWidth,
                      withShadow && !isDisabled && shadowStyle,
                      state.pressed && preset === "outline" && styles.pressedMuted,
                      state.pressed && preset === "ghost" && styles.pressedMuted,
                      state.pressed && styles.pressed,
                      state.pressed && pressedStyleOverride,
                      isDisabled && styles.disabled,
                      isDisabled && disabledStyleOverride,
                      loading && restingWidth !== undefined && !fullWidth && { width: restingWidth },
                      // Spread array styles from Slot to prevent nested arrays on web
                      ...(Array.isArray(styleOverride) ? styleOverride : [styleOverride]),
                      // Last, so a caller's `boxShadow` cannot take the ring away.
                      showsFocusRing && focusRingStyle,
                    ]}
                    onLayout={measuresRestingWidth ? handleButtonLayout : undefined}
                  >
                    {loading && (
                      <View style={[styles.loaderOverlay, { pointerEvents: "none" }]}>
                        <ActivityIndicator
                          size="small"
                          color={StyleSheet.flatten(getLabelStyle(state.pressed))?.color ?? textColor}
                        />
                      </View>
                    )}

                    <View {...stateSurfaceProps()} style={[styles.content, loading && styles.loadingContent, { pointerEvents: loading ? "none" : "auto" }]}>
                      {!!LeftAccessory && (
                        <LeftAccessory
                          style={styles.leftAccessory}
                          pressableState={state}
                          disabled={isDisabled}
                        />
                      )}

                      {(tx || text) ? (
                        <StyledText
                          tx={tx}
                          text={text}
                          txOptions={txOptions}
                          style={getLabelStyle(state.pressed)}
                        />
                      ) : (
                        // Children render as-is. For text content, use the explicit
                        // <Button.Text> subcomponent so it inherits control typography
                        // via context instead of relying on a runtime `typeof` check.
                        children ?? null
                      )}

                      {!!RightAccessory && (
                        <RightAccessory
                          style={styles.rightAccessory}
                          pressableState={state}
                          disabled={isDisabled}
                        />
                      )}
                    </View>

                    {/* Transparent hit extender (web); last child so it paints above the content. */}
                    <WebHitTarget insets={webHitInsets} border={hitBorder} testID="button-hit-target" />
                  </View>
                </Animated.View>
              )}
            </Pressable>
          </View>
        </TextStyleContext.Provider>
      </TextSelectabilityContext.Provider>
    </TextColorContext.Provider>
  );
}

/**
 * Button.Text
 * Text content for a Button. Inherits the button's control typography, color,
 * and non-selectable behavior from context, so callers state their intent
 * explicitly instead of relying on the component to inspect `typeof children`.
 *
 * ```tsx
 * <Button onPress={save}>
 *   <Button.Text>Save</Button.Text>
 * </Button>
 * ```
 */
function ButtonText(props: TextProps) {
  return <StyledText {...props} />;
}

/**
 * Button.Icon
 * Icon content for a Button. Defaults its color to the button's text color
 * (from context) and is decorative by default, since the label conveys meaning.
 *
 * ```tsx
 * <Button onPress={like}>
 *   <Button.Icon name="heart" />
 *   <Button.Text>Like</Button.Text>
 * </Button>
 * ```
 */
function ButtonIcon(props: IconProps) {
  const contextColor = use(TextColorContext);
  return <Icon decorative color={contextColor} {...props} />;
}

const createStyles = (theme: Theme, size: ButtonSize) => {
  const sizeConfig = SIZE_CONFIGS[size];

  return StyleSheet.create({
    button: {
      position: "relative",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      borderRadius: spacing.radiusSm,
      paddingVertical: sizeConfig.paddingVertical,
      paddingHorizontal: sizeConfig.paddingHorizontal,
      minHeight: sizeConfig.height,
      flexShrink: 0,
      ...(Platform.OS === "web" && { cursor: "pointer" as any }),
    } as ViewStyle,
    // Shrinks with the button, so a long label wraps inside the button's own
    // width instead of running out of it. `minWidth: 0` lets a flex item go
    // below its longest word's width on web.
    content: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 1,
      minWidth: 0,
    } as ViewStyle,
    loadingContent: {
      opacity: 0,
    } as ViewStyle,
    buttonDefault: {
      backgroundColor: theme.colors.primary,
    } as ViewStyle,
    buttonSecondary: {
      backgroundColor: theme.colors.secondary,
    } as ViewStyle,
    buttonDestructive: {
      backgroundColor: theme.colors.destructive,
    } as ViewStyle,
    buttonOutline: {
      backgroundColor: "transparent",
      borderWidth: OUTLINE_BORDER_WIDTH,
      borderColor: theme.colors.input,
    } as ViewStyle,
    buttonGhost: {
      backgroundColor: "transparent",
    } as ViewStyle,
    buttonLink: {
      backgroundColor: "transparent",
      paddingVertical: 0,
      paddingHorizontal: 0,
    } as ViewStyle,
    fullWidth: {
      width: "100%",
    } as ViewStyle,
    text: {
      // Button labels render at medium weight. The fontFamily (+ numeric
      // fontWeight on web) is NOT set here: it's resolved per-render through
      // the theme store (`useFontStyle("medium")` in ButtonRoot) and layered
      // right after this style, so `setFonts` overrides reach button labels.
      fontSize: sizeConfig.fontSize,
      textAlign: "center",
      lineHeight: sizeConfig.fontSize * 1.4,
      flexShrink: 1,
      userSelect: "none",
    } as TextStyle,
    pressed: {
      opacity: interaction.pressedOpacity,
    } as ViewStyle,
    pressedMuted: {
      backgroundColor: theme.colors.muted,
    } as ViewStyle,
    // The container's pressed opacity already dims the label; a second layer
    // here would compound it.
    pressedText: {} as TextStyle,
    // Web: Chrome draws a half-transparent button's label through its own
    // layer, which left a faint darker band behind the label of a filled
    // button. Promoting the disabled surface to a layer of its own draws the
    // fill and label together.
    disabled: {
      opacity: interaction.disabledOpacity,
      ...(Platform.OS === "web" && ({ willChange: "opacity" } as ViewStyle)),
    } as ViewStyle,
    // An accessory (an icon) keeps its size while the label shrinks.
    leftAccessory: {
      marginRight: spacing.sm,
      flexShrink: 0,
    } as ViewStyle,
    rightAccessory: {
      marginLeft: spacing.sm,
      flexShrink: 0,
    } as ViewStyle,
    loaderOverlay: {
      ...StyleSheet.absoluteFill,
      alignItems: "center",
      justifyContent: "center",
    } as ViewStyle,
  });
};

const themedStyles = /*#__PURE__*/ createThemedStyles((theme: Theme) => ({
  sm: createStyles(theme, "sm"),
  md: createStyles(theme, "md"),
  lg: createStyles(theme, "lg"),
}));

/**
 * Button with explicit subcomponents.
 * - `Button.Text` for label text (inherits control typography)
 * - `Button.Icon` for icons (inherits the button's text color)
 *
 * The `tx`/`text` props remain the simplest path for plain labels.
 */
const Button = Object.assign(ButtonRoot, {
  Text: ButtonText,
  Icon: ButtonIcon,
});

export { Button, ButtonText, ButtonIcon };
