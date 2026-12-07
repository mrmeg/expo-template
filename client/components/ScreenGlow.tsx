import { Platform, StyleSheet, View, type ViewStyle } from "react-native";
import { AmbientGlow } from "@mrmeg/expo-ui/components/Glass";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme, useTreatment, withAlpha } from "@mrmeg/expo-ui/hooks";

/**
 * Lumen's companions to the accent: a violet and a peach, per scheme. Raw
 * colors are this file's data; the strongest source is the theme's accent.
 */
const COMPANIONS = {
  light: ["#A78BFA", "#FDBA74"],
  dark: ["#7C6CF0", "#F59E6B"],
} as const;

/** Short top feather on Android only, where the native stack header is solid. */
const ANDROID_FADE_IN_HEIGHT = 48;

/** How far the glow reaches down the screen, matching Material Lab. */
const GLOW_HEIGHT = 860;

/**
 * iOS: a tab screen scrolls under the see-through header, so the glow starts
 * this far above the content to light the header too (the scroll view does
 * not clip its inset area). On web the glow lifts slightly above the top edge
 * so translucent headers and full-bleed panes share Material Lab's wash.
 */
const IOS_UNDER_HEADER = 160;
const WEB_LIFT = spacing.xxl;

/**
 * The ambient light behind a screen's top under `chrome: "glass"` (Lumen, the
 * template app's default style); nothing under Refined. Provided once via
 * `UIProvider`'s `screenBackdrop` for every `Screen` and mounted directly on
 * the few full-bleed views that do not use `Screen`. `AmbientGlow` reaches 0
 * inside its own bounds (`atY + sizeY <= 100%`), so no bottom fade veil is needed.
 */
export function ScreenGlow() {
  const chrome = useTreatment("chrome");
  const { theme, scheme } = useTheme();
  if (chrome !== "glass") return null;
  const isIos = Platform.OS === "ios";
  const isAndroid = Platform.OS === "android";
  const lift = isIos ? IOS_UNDER_HEADER : isAndroid ? 0 : WEB_LIFT;
  const background = theme.colors.background;
  const clear = withAlpha(background, 0);
  const androidFadeIn = isAndroid
    ? ({ backgroundImage: `linear-gradient(to bottom, ${background}, ${clear})` } as ViewStyle)
    : null;
  return (
    <View
      style={[
        styles.glow,
        { top: -lift, height: GLOW_HEIGHT + (isIos ? lift : 0) },
        isIos ? null : styles.bounded,
      ]}
      aria-hidden
    >
      <AmbientGlow colors={[theme.colors.accent, ...COMPANIONS[scheme]]} style={StyleSheet.absoluteFill} />
      {androidFadeIn ? <View style={[styles.fadeIn, androidFadeIn]} /> : null}
    </View>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  glow: {
    position: "absolute",
    left: 0,
    right: 0,
    pointerEvents: "none",
  },
  bounded: {
    maxHeight: "100%",
    overflow: "hidden",
  },
  fadeIn: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: ANDROID_FADE_IN_HEIGHT,
  },
});
