import { Platform, Pressable } from "react-native";
import { router } from "expo-router";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { targetSlopFor, WebHitTarget } from "@mrmeg/expo-ui/lib";
import { keepsEarlyTap } from "@/client/lib/earlyTaps";
import { canGoBack } from "./backBehavior";
import { blurActiveElementOnWeb } from "./blurActiveElementOnWeb";

/** Drawn size: the 24 px chevron plus its 8 px left padding. */
const DRAWN_WIDTH = 32;
const DRAWN_HEIGHT = 24;

/**
 * Back button for web that handles the case where browser refresh
 * loses Stack navigator history. On native, returns null.
 */
function handlePress() {
  blurActiveElementOnWeb();

  if (canGoBack(router)) {
    router.back();
  } else {
    router.replace("/(main)/(tabs)");
  }
}

export function WebBackButton({ tintColor }: { tintColor?: string }) {
  const { theme } = useTheme();

  if (Platform.OS !== "web") return null;

  const color = tintColor || theme.colors.foreground;

  return (
    // Web only, so the hit area is the web extender around the chevron.
    <Pressable
      {...keepsEarlyTap}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      style={{ paddingLeft: 8 }}
    >
      <Icon name="chevron-left" size={24} color={color} />
      <WebHitTarget insets={targetSlopFor(DRAWN_WIDTH, DRAWN_HEIGHT)} />
    </Pressable>
  );
}
