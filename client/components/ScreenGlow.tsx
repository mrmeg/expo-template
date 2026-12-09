import { Platform, StyleSheet, View } from "react-native";
import { AmbientGlow } from "@mrmeg/expo-ui/components/Glass";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme, useTreatment } from "@mrmeg/expo-ui/hooks";

/**
 * Lumen's companions to the accent: a violet and a peach, per scheme. Raw
 * colors are this file's data; the strongest source is the theme's accent.
 */
const COMPANIONS = {
  light: ["#A78BFA", "#FDBA74"],
  dark: ["#7C6CF0", "#F59E6B"],
} as const;

/** How far the glow reaches down the screen, matching Material Lab. */
const GLOW_HEIGHT = 860;

/**
 * iOS: a tab screen's scroll view adjusts its top inset for the status bar, so
 * the glow starts above `y = 0` to wash seamlessly behind the status bar,
 * transparent header, and overscroll bounce. On web the glow lifts slightly
 * above the top edge so translucent headers and full-bleed panes share Material
 * Lab's wash. On Android the transparent header overlays `y = 0`, so the glow
 * starts flush at the top behind the status bar and title with no seam.
 */
const IOS_UNDER_HEADER = 160;
const WEB_LIFT = spacing.xxl;

/**
 * The ambient light behind a screen's top under `chrome: "glass"` (Lumen, the
 * template app's default style); nothing under Refined. Provided once via
 * `UIProvider`'s `screenBackdrop` for every `Screen` and mounted directly on
 * the few full-bleed views that do not use `Screen`. `AmbientGlow` reaches 0
 * inside its own bounds (`atY + sizeY <= 100%`), so no top or bottom fade veil
 * is needed on any platform.
 */
export function ScreenGlow() {
  const chrome = useTreatment("chrome");
  const { theme, scheme } = useTheme();
  if (chrome !== "glass") return null;
  const isIos = Platform.OS === "ios";
  const isAndroid = Platform.OS === "android";
  const lift = isIos ? IOS_UNDER_HEADER : isAndroid ? 0 : WEB_LIFT;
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
});
