import React, { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, View, type ColorValue, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Glass } from "@mrmeg/expo-ui/components/Glass";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import { glassEdges, glassMaterials, spacing, type Theme } from "@mrmeg/expo-ui/constants";
import { useReducedMotion, useTheme, useTreatment, useWindowInsets, withAlpha } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { NativeHeaderRegistry } from "./nativeHeaderStore";

/** Standard native navigation bar height below the status bar / safe-area inset. */
export const NATIVE_HEADER_BAR_HEIGHT = Platform.OS === "ios" ? 44 : 56;

const SLIDE_DURATION_MS = 220;
const BACKDROP_DURATION_MS = 180;
const SLIDE_EASING = Easing.bezier(0.2, 0, 0, 1);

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
 * Transparent, scroll-hiding native stack header for iOS and Android.
 *
 * - At the top of a screen (`elevated === false`), its background is fully
 *   transparent so the ambient glow washes cleanly behind the status bar and
 *   title on both platforms with no seam.
 * - Scrolling down slides the header smoothly up out of view and turns off
 *   pointer events so touches hit the page underneath.
 * - Scrolling back up reveals the header with a frosted/translucent backdrop
 *   (or solid bar under Refined) so the title and back button stay legible over
 *   mid-page content.
 */
export function NativeAutoHideHeader({
  back,
  options,
  route,
  navigation,
  registry,
}: NativeAutoHideHeaderProps) {
  const insets = useWindowInsets();
  const { theme, scheme } = useTheme();
  const glassChrome = useTreatment("chrome") === "glass";
  const reducedMotion = useReducedMotion();
  const styles = themedStyles(theme);

  const totalHeight = nativeHeaderHeightFor(insets.top);
  const [headerState, setHeaderState] = useState(() => registry.getState(route.key));
  const [settledHidden, setSettledHidden] = useState(headerState.hidden);

  useEffect(() => {
    setHeaderState(registry.getState(route.key));
    return registry.subscribe(route.key, setHeaderState);
  }, [registry, route.key]);

  useEffect(() => {
    if (!headerState.hidden) {
      setSettledHidden(false);
      return;
    }
    if (reducedMotion) {
      setSettledHidden(true);
      return;
    }
    const timer = setTimeout(() => setSettledHidden(true), SLIDE_DURATION_MS);
    return () => clearTimeout(timer);
  }, [headerState.hidden, reducedMotion]);

  const translateY = useSharedValue(headerState.hidden ? -totalHeight : 0);
  const contentOpacity = useSharedValue(headerState.hidden ? 0 : 1);
  const backdropOpacity = useSharedValue(!headerState.hidden && headerState.elevated ? 1 : 0);
  const statusBarVeilOpacity = useSharedValue(headerState.hidden ? 1 : 0);

  useEffect(() => {
    const slideDuration = reducedMotion ? 0 : SLIDE_DURATION_MS;
    const fadeDuration = reducedMotion ? 0 : BACKDROP_DURATION_MS;
    translateY.value = withTiming(headerState.hidden ? -totalHeight : 0, {
      duration: slideDuration,
      easing: SLIDE_EASING,
    });
    contentOpacity.value = withTiming(headerState.hidden ? 0 : 1, {
      duration: slideDuration,
      easing: SLIDE_EASING,
    });
    backdropOpacity.value = withTiming(!headerState.hidden && headerState.elevated ? 1 : 0, {
      duration: fadeDuration,
      easing: SLIDE_EASING,
    });
    statusBarVeilOpacity.value = withTiming(headerState.hidden ? 1 : 0, {
      duration: fadeDuration,
      easing: SLIDE_EASING,
    });
  }, [
    headerState.hidden,
    headerState.elevated,
    totalHeight,
    reducedMotion,
    translateY,
    contentOpacity,
    backdropOpacity,
    statusBarVeilOpacity,
  ]);

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: contentOpacity.value,
  }));

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const statusBarVeilAnimatedStyle = useAnimatedStyle(() => ({
    opacity: statusBarVeilOpacity.value,
  }));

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
  const backdropFill = glassChrome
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
  const statusBarVeilStyle =
    insets.top > 0
      ? ({
        height: insets.top + spacing.sm,
        backgroundImage: `linear-gradient(to bottom, ${withAlpha(theme.colors.background, 0.94)} 0%, ${withAlpha(theme.colors.background, 0.72)} 68%, ${withAlpha(theme.colors.background, 0)} 100%)`,
      } as ViewStyle)
      : null;

  return (
    <View
      style={[
        settledHidden ? { height: insets.top } : { height: totalHeight },
        { pointerEvents: slotPointerEvents },
      ]}
    >
      {statusBarVeilStyle ? (
        <Animated.View
          testID="native-header-status-veil"
          style={[styles.statusBarVeil, statusBarVeilStyle, statusBarVeilAnimatedStyle]}
        />
      ) : null}

      <Animated.View
        testID="native-auto-hide-header"
        style={[
          styles.wrapper,
          { height: totalHeight, paddingTop: insets.top, pointerEvents: slotPointerEvents },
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
          <View style={[StyleSheet.absoluteFill, { backgroundColor: backdropFill }]} />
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
