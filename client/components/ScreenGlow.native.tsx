import { Platform, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { AmbientGlow } from "@mrmeg/expo-ui/components/Glass";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme, useTreatment } from "@mrmeg/expo-ui/hooks";
import { useScreenGlowOverscrollStyle } from "@/client/lib/navigation/nativeHeaderScroll";

/**
 * Lumen's companions to the accent: a violet and a peach, per scheme. Raw
 * colors are this file's data; the strongest source is the theme's accent.
 * Keep in step with `ScreenGlow.tsx`.
 */
const COMPANIONS = {
  light: ["#A78BFA", "#FDBA74"],
  dark: ["#7C6CF0", "#F59E6B"],
} as const;

/** How far the glow reaches down the screen, matching Material Lab. */
const GLOW_HEIGHT = 860;

/**
 * iOS: a tab screen's scroll view adjusts its top inset for the status bar, so
 * the glow starts above `y = 0` to wash seamlessly behind the status bar and
 * transparent header. During a pull past the top (`scrollY < 0`), a glow inside
 * a `ScrollView` counter-translates on the UI thread (`useScreenGlowOverscrollStyle`)
 * so the glow stays pinned to the top edge of the screen with no band or step
 * at any pull depth. On Android the transparent header overlays `y = 0`, so the
 * glow starts flush at the top behind the status bar and title with no seam.
 */
const IOS_UNDER_HEADER = 160;
const WEB_LIFT = spacing.xxl;

export function ScreenGlow() {
  const chrome = useTreatment("chrome");
  const { theme, scheme } = useTheme();
  const overscrollStyle = useScreenGlowOverscrollStyle();

  if (chrome !== "glass") return null;

  const colors = [theme.colors.accent, ...COMPANIONS[scheme]];
  const isIos = Platform.OS === "ios";
  const isAndroid = Platform.OS === "android";
  const lift = isIos ? IOS_UNDER_HEADER : isAndroid ? 0 : WEB_LIFT;
  const boxStyle = [
    styles.glow,
    { top: -lift, height: GLOW_HEIGHT + (isIos ? lift : 0) },
    isIos ? null : styles.bounded,
  ];

  if (isIos && overscrollStyle) {
    return (
      <Animated.View testID="screen-glow" style={[...boxStyle, overscrollStyle]} aria-hidden>
        <AmbientGlow colors={colors} style={StyleSheet.absoluteFill} />
      </Animated.View>
    );
  }

  return (
    <View testID="screen-glow" style={boxStyle} aria-hidden>
      <AmbientGlow colors={colors} style={StyleSheet.absoluteFill} />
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
