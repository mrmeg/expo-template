import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Platform, Pressable, StyleSheet, View, type ColorValue, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import { Glass } from "@mrmeg/expo-ui/components/Glass";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import { glassEdges, glassMaterials, spacing, type Theme } from "@mrmeg/expo-ui/constants";
import { useReducedMotion, useTheme, useTreatment, useWindowInsets, withAlpha } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { resolveNativeHeaderVisuals } from "@/client/logic/navigation/topBarAutoHide";
import type { NativeHeaderRegistry } from "./nativeHeaderStore";

/** Standard native navigation bar height below the status bar / safe-area inset. */
export const NATIVE_HEADER_BAR_HEIGHT = Platform.OS === "ios" ? 44 : 56;

/** Soft lower fade height (pt) under the status-bar veil so it has no hard edge (8–12 pt). */
export const STATUS_BAR_VEIL_FADE_HEIGHT = 10;

/** Status-bar veil surface fill alpha under glass looks (kept >= 0.90 so text cannot read through). */
export const STATUS_BAR_VEIL_GLASS_BLUR_ALPHA = 0.95;
export const STATUS_BAR_VEIL_GLASS_SOLID_ALPHA = 0.96;

const SLIDE_SETTLE_DELAY_MS = 220;
/** The largest standard text size; accessibility sizes do not grow the bar's title further. */
const HEADER_TITLE_MAX_SCALE = 1.35;

type ExpoBlur = typeof import("expo-blur");
let cachedExpoBlur: ExpoBlur | null | undefined;
function loadExpoBlur(): ExpoBlur | null {
  if (cachedExpoBlur === undefined) {
    try {
      cachedExpoBlur = require("expo-blur") as ExpoBlur;
    } catch {
      cachedExpoBlur = null;
    }
  }
  return cachedExpoBlur;
}

export interface StatusBarVeilSpec {
  topAlpha: number;
  topColor: string;
  fadeHeight: number;
  fadeBackgroundImage: string;
  useBlur: boolean;
}

/**
 * Compute the status-bar veil appearance shown while the header is hidden
 * mid-scroll:
 * - Over `insets.top`: >= 90% of the page's surface colour (with blur under iOS
 *   glass looks; solid 100% under Refined) so scrolled text cannot be read
 *   behind the clock or system icons.
 * - Over the final 10 pt below `insets.top`: smooth multi-stop fade to 0 so
 *   there is no hard lower edge.
 */
export function resolveStatusBarVeilSpec({
  backgroundColor,
  glassChrome,
  hasBlur,
}: {
  backgroundColor: string;
  glassChrome: boolean;
  hasBlur: boolean;
}): StatusBarVeilSpec {
  const useBlur = glassChrome && hasBlur;
  const topAlpha = !glassChrome
    ? 1
    : useBlur
      ? STATUS_BAR_VEIL_GLASS_BLUR_ALPHA
      : STATUS_BAR_VEIL_GLASS_SOLID_ALPHA;
  const topColor = !glassChrome ? backgroundColor : withAlpha(backgroundColor, topAlpha);
  const midColor = withAlpha(backgroundColor, Number((topAlpha * 0.55).toFixed(3)));
  const lowColor = withAlpha(backgroundColor, Number((topAlpha * 0.16).toFixed(3)));
  const clearColor = withAlpha(backgroundColor, 0);
  const fadeBackgroundImage =
    `linear-gradient(to bottom, ${topColor} 0%, ${midColor} 45%, ${lowColor} 80%, ${clearColor} 100%)`;

  return {
    topAlpha,
    topColor,
    fadeHeight: STATUS_BAR_VEIL_FADE_HEIGHT,
    fadeBackgroundImage,
    useBlur,
  };
}

export interface NativeAutoHideHeaderProps {
  back?: { title?: string };
  options: {
    title?: string;
    headerTitle?:
      | string
      | ((props: { children: string; tintColor?: string }) => React.ReactNode);
    headerTintColor?: ColorValue | null;
    headerBackVisible?: boolean;
    headerLeft?: (props: {
      tintColor?: string;
      canGoBack?: boolean;
      label?: string;
    }) => React.ReactNode;
    headerRight?: (props: {
      tintColor?: string;
      canGoBack?: boolean;
    }) => React.ReactNode;
  };
  route: { key: string; name: string };
  navigation: { goBack: () => void };
  registry: NativeHeaderRegistry;
  /** True on routes whose content sits behind the header at rest (e.g. inverted Chat). */
  pinnedBackdrop?: boolean;
}

/**
 * Total height of the overlaying native header for a given top safe-area inset.
 * Shared between `NativeAutoHideHeader` and `NativeScreenChromeProvider` so
 * screens reserve the exact bar height on the first frame with no jump.
 */
export function nativeHeaderHeightFor(topInset: number): number {
  return topInset + NATIVE_HEADER_BAR_HEIGHT;
}

/**
 * Transparent, UI-thread scroll-driven native stack header for iOS and Android.
 *
 * - At rest at the top of a page, its background is fully transparent so the
 *   ambient glow washes behind the status bar and title with no seam.
 * - Scrolling down from the top moves the header 1:1 with the page content on
 *   the UI thread so content never crosses behind the title or controls, then
 *   latches hidden behind an opaque/frosted status-bar veil.
 * - Scrolling up reveals the header with its backdrop already at full strength
 *   on the very first visible frame; returning to the top fades the backdrop
 *   back to transparent.
 * - Pinned routes (inverted lists) keep the full-strength backdrop covering the
 *   status bar and header bar at all times and never auto-hide.
 */
export function NativeAutoHideHeader({
  back,
  options,
  route,
  navigation,
  registry,
  pinnedBackdrop = false,
}: NativeAutoHideHeaderProps) {
  const insets = useWindowInsets();
  const { theme, scheme } = useTheme();
  const glassChrome = useTreatment("chrome") === "glass";
  const reducedMotion = useReducedMotion();
  const styles = themedStyles(theme);

  const topInset = insets.top;
  const totalHeight = nativeHeaderHeightFor(topInset);
  const motion = useMemo(
    () => registry.getMotion(route.key, { pinnedBackdrop }),
    [registry, route.key, pinnedBackdrop],
  );
  const subscribeHeader = useCallback(
    (onStoreChange: () => void) => registry.subscribe(route.key, onStoreChange, { pinnedBackdrop }),
    [registry, route.key, pinnedBackdrop],
  );
  const getHeaderSnapshot = useCallback(
    () => registry.getState(route.key, { pinnedBackdrop }),
    [registry, route.key, pinnedBackdrop],
  );
  const headerState = useSyncExternalStore(subscribeHeader, getHeaderSnapshot, getHeaderSnapshot);
  const [hiddenTimerDone, setHiddenTimerDone] = useState(false);

  useEffect(() => {
    motion.syncLayoutMetrics(NATIVE_HEADER_BAR_HEIGHT, topInset, reducedMotion);
  }, [motion, topInset, reducedMotion]);

  useEffect(() => {
    if (!headerState.hidden || reducedMotion) return;
    const timer = setTimeout(() => setHiddenTimerDone(true), SLIDE_SETTLE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setHiddenTimerDone(false);
    };
  }, [headerState.hidden, reducedMotion]);

  const settledHidden = headerState.hidden && (reducedMotion || hiddenTimerDone);

  // Destructure only UI-shareable mutables before entering Reanimated worklets.
  const translateYSV = motion.translateY as SharedValue<number>;
  const backdropOpacitySV = motion.backdropOpacity as SharedValue<number>;
  const scrollYSV = motion.scrollY as SharedValue<number>;
  const hiddenSV = motion.hidden as SharedValue<boolean>;
  const pinnedBackdropSV = motion.pinnedBackdrop as SharedValue<boolean>;

  const containerAnimatedStyle = useAnimatedStyle(() => {
    const visuals = resolveNativeHeaderVisuals({
      translateY: translateYSV.value,
      backdropOpacity: backdropOpacitySV.value,
      scrollY: scrollYSV.value,
      hidden: hiddenSV.value,
      barHeight: NATIVE_HEADER_BAR_HEIGHT,
      topInset,
      pinnedBackdrop: pinnedBackdropSV.value,
      reducedMotion,
    });
    return {
      transform: [{ translateY: visuals.translateY }],
      opacity: visuals.wrapperOpacity,
    };
  }, [translateYSV, backdropOpacitySV, scrollYSV, hiddenSV, pinnedBackdropSV, topInset, reducedMotion]);

  const backdropAnimatedStyle = useAnimatedStyle(() => {
    const visuals = resolveNativeHeaderVisuals({
      translateY: translateYSV.value,
      backdropOpacity: backdropOpacitySV.value,
      scrollY: scrollYSV.value,
      hidden: hiddenSV.value,
      barHeight: NATIVE_HEADER_BAR_HEIGHT,
      topInset,
      pinnedBackdrop: pinnedBackdropSV.value,
      reducedMotion,
    });
    return {
      opacity: visuals.backdropOpacity,
    };
  }, [translateYSV, backdropOpacitySV, scrollYSV, hiddenSV, pinnedBackdropSV, topInset, reducedMotion]);

  const statusBarVeilAnimatedStyle = useAnimatedStyle(() => {
    const visuals = resolveNativeHeaderVisuals({
      translateY: translateYSV.value,
      backdropOpacity: backdropOpacitySV.value,
      scrollY: scrollYSV.value,
      hidden: hiddenSV.value,
      barHeight: NATIVE_HEADER_BAR_HEIGHT,
      topInset,
      pinnedBackdrop: pinnedBackdropSV.value,
      reducedMotion,
    });
    return {
      opacity: visuals.statusBarVeilOpacity,
    };
  }, [translateYSV, backdropOpacitySV, scrollYSV, hiddenSV, pinnedBackdropSV, topInset, reducedMotion]);

  const tintColor =
    typeof options.headerTintColor === "string" ? options.headerTintColor : theme.colors.foreground;
  const canGoBack = back != null;
  const showBackButton = canGoBack && options.headerBackVisible !== false;
  const rawTitle =
    typeof options.headerTitle === "string"
      ? options.headerTitle
      : options.title ?? route.name;

  const isIos = Platform.OS === "ios";
  const BlurView = isIos && glassChrome ? loadExpoBlur()?.BlurView : null;
  const material = glassMaterials[scheme].regular;
  const edge = glassEdges[scheme];
  // Android draws no blur here, so any gap in the fill shows sharp, readable
  // text behind the title and the clock: its header is opaque in every look.
  const seeThrough = glassChrome && isIos;
  const backdropFill = seeThrough
    ? withAlpha(theme.colors.background, BlurView ? material.fill : material.solid)
    : theme.colors.background;
  const backdropBorder = glassChrome ? edge.border : theme.colors.border;

  const leftElement = options.headerLeft
    ? options.headerLeft({ tintColor, canGoBack, label: back?.title })
    : showBackButton
      ? (
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          testID="native-header-back"
          hitSlop={spacing.xs}
          style={({ pressed }) => [styles.backPressable, pressed && styles.pressed]}
        >
          {isIos && glassChrome ? (
            <Glass variant="control" interactive radius={spacing.radiusFull} style={styles.iosGlassBack}>
              <Icon name="chevron-left" size={20} color={tintColor} />
            </Glass>
          ) : (
            <View style={styles.plainBack}>
              <Icon name={isIos ? "chevron-left" : "arrow-left"} size={22} color={tintColor} />
            </View>
          )}
        </Pressable>
      )
      : null;

  const rightElement = options.headerRight
    ? options.headerRight({ tintColor, canGoBack })
    : null;

  const titleElement =
    typeof options.headerTitle === "function" ? (
      options.headerTitle({ children: rawTitle, tintColor })
    ) : (
      <SansSerifBoldText
        size={isIos ? "body" : "lg"}
        numberOfLines={1}
        // The bar is a fixed height, as the system's is: its title stops
        // growing at the largest standard text size instead of being cut off.
        maxFontSizeMultiplier={HEADER_TITLE_MAX_SCALE}
        accessibilityRole="header"
        style={[
          styles.title,
          { color: tintColor },
          isIos ? styles.titleIos : styles.titleAndroid,
        ]}
      >
        {rawTitle}
      </SansSerifBoldText>
    );

  const slotPointerEvents = headerState.hidden ? ("none" as const) : ("box-none" as const);
  const veil = topInset > 0
    ? resolveStatusBarVeilSpec({
      backgroundColor: theme.colors.background,
      glassChrome: seeThrough,
      hasBlur: Boolean(BlurView),
    })
    : null;

  return (
    <View
      style={[
        settledHidden ? { height: topInset } : { height: totalHeight },
        { pointerEvents: slotPointerEvents },
      ]}
    >
      {veil ? (
        <Animated.View
          testID="native-header-status-veil"
          style={[
            styles.statusBarVeil,
            { height: topInset + veil.fadeHeight },
            statusBarVeilAnimatedStyle,
          ]}
        >
          <View testID="native-header-status-veil-bar" style={[styles.statusBarVeilBar, { height: topInset }]}>
            {veil.useBlur && BlurView ? (
              <BlurView
                testID="native-header-status-veil-blur"
                intensity={material.blur}
                tint={scheme === "dark" ? "dark" : "light"}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            <View
              testID="native-header-status-veil-fill"
              style={[StyleSheet.absoluteFill, { backgroundColor: veil.topColor }]}
            />
          </View>
          <View
            testID="native-header-status-veil-fade"
            style={{ height: veil.fadeHeight, backgroundImage: veil.fadeBackgroundImage } as ViewStyle}
          />
        </Animated.View>
      ) : null}

      <Animated.View
        testID="native-auto-hide-header"
        style={[
          styles.wrapper,
          { height: totalHeight, paddingTop: topInset, pointerEvents: slotPointerEvents },
          !headerState.hidden && styles.elevatedLayer,
          containerAnimatedStyle,
        ]}
      >
        <Animated.View
          testID="native-header-backdrop"
          style={[
            StyleSheet.absoluteFill,
            styles.backdrop,
            { borderBottomColor: backdropBorder },
            backdropAnimatedStyle,
          ]}
        >
          {BlurView ? (
            <BlurView
              intensity={material.blur}
              tint={scheme === "dark" ? "dark" : "light"}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <View
            testID="native-header-backdrop-fill"
            style={[StyleSheet.absoluteFill, { backgroundColor: backdropFill }]}
          />
        </Animated.View>

        <View style={styles.row}>
          {isIos || leftElement ? (
            <View testID="native-header-left-slot" style={styles.leftSlot}>
              {leftElement}
            </View>
          ) : null}
          {isIos ? (
            <View style={styles.iosTitleOverlay}>
              {titleElement}
            </View>
          ) : (
            <View style={[styles.androidTitleSlot, leftElement ? styles.androidTitleWithBack : null]}>
              {titleElement}
            </View>
          )}
          {isIos || rightElement ? <View style={styles.rightSlot}>{rightElement}</View> : null}
        </View>
      </Animated.View>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    statusBarVeil: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 11,
      elevation: 7,
      pointerEvents: "none",
    },
    statusBarVeilBar: {
      overflow: "hidden",
    },
    wrapper: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      justifyContent: "flex-end",
    },
    elevatedLayer: {
      zIndex: 10,
      elevation: 6,
    },
    backdrop: {
      overflow: "hidden",
      borderBottomWidth: StyleSheet.hairlineWidth,
      pointerEvents: "none",
    },
    row: {
      height: NATIVE_HEADER_BAR_HEIGHT,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: spacing.screenPadding,
    },
    leftSlot: {
      minWidth: 40,
      flexDirection: "row",
      alignItems: "center",
      zIndex: 2,
    },
    rightSlot: {
      minWidth: 40,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      zIndex: 2,
    },
    iosTitleOverlay: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      paddingHorizontal: 64,
      alignItems: "center",
      justifyContent: "center",
      pointerEvents: "none",
    },
    androidTitleSlot: {
      flex: 1,
      justifyContent: "center",
      paddingRight: spacing.sm,
    },
    androidTitleWithBack: {
      marginLeft: spacing.xs,
    },
    title: {
      color: theme.colors.foreground,
    },
    titleIos: {
      textAlign: "center",
    },
    titleAndroid: {
      textAlign: "left",
    },
    backPressable: {
      alignItems: "center",
      justifyContent: "center",
    },
    iosGlassBack: {
      width: 36,
      height: 36,
      alignItems: "center",
      justifyContent: "center",
    },
    plainBack: {
      width: 36,
      height: 36,
      borderRadius: spacing.radiusFull,
      alignItems: "center",
      justifyContent: "center",
    },
    pressed: {
      opacity: 0.65,
    },
  });

const themedStyles = createThemedStyles(createStyles);
