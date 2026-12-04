import { Platform, StyleSheet, View, type ViewStyle } from "react-native";
import { AmbientGlow } from "@mrmeg/expo-ui/components/Glass";
import { useTheme, useTreatment, withAlpha } from "@mrmeg/expo-ui/hooks";

/**
 * Lumen's companions to the accent: a violet and a peach, per scheme. Raw
 * colors are this file's data; the strongest source is the theme's accent.
 */
const COMPANIONS = {
  light: ["#A78BFA", "#FDBA74"],
  dark: ["#7C6CF0", "#F59E6B"],
} as const;

/** Android and web: how far the glow takes to fade in below the solid bar. */
const FADE_HEIGHT = 120;

/** How far the glow reaches down the screen. */
const GLOW_HEIGHT = 440;

/**
 * iOS: a tab screen scrolls under the see-through header, so the glow starts
 * this far above the content to light the header too (the scroll view does
 * not clip its inset area). Elsewhere the header is solid or absent.
 */
const IOS_UNDER_HEADER = 160;

/**
 * The ambient light behind a screen's top under `chrome: "glass"` (Settings →
 * Style → Lumen); nothing under Refined. Put it first inside the screen's
 * scroll content: it is absolute, ignores touches, and later children draw
 * over it.
 */
export function ScreenGlow() {
  const chrome = useTreatment("chrome");
  const { theme, scheme } = useTheme();
  if (chrome !== "glass") return null;
  const underHeader = Platform.OS === "ios";
  const lift = underHeader ? IOS_UNDER_HEADER : 0;
  // Android's header and web's top bar are solid: the glow fades in below
  // them rather than starting at a hard edge.
  const fade = underHeader
    ? null
    : ({
      backgroundImage: `linear-gradient(to bottom, ${theme.colors.background}, ${withAlpha(theme.colors.background, 0)})`,
    } as ViewStyle);
  return (
    <View style={[styles.glow, { top: -lift, height: GLOW_HEIGHT + lift }]} aria-hidden>
      <AmbientGlow colors={[theme.colors.accent, ...COMPANIONS[scheme]]} intensity={0.6} style={StyleSheet.absoluteFill} />
      {fade ? <View style={[styles.fade, fade]} /> : null}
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
  fade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: FADE_HEIGHT,
  },
});
