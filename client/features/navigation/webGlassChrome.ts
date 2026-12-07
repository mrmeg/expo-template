import { Platform, type ViewStyle } from "react-native";
import { glassEdges, glassMaterials } from "@mrmeg/expo-ui/constants";
import { useTheme, useTreatment, withAlpha } from "@mrmeg/expo-ui/hooks";

/**
 * Web chrome under `chrome: "glass"` (Lumen, the template app's default): the
 * sticky top bar and stack headers take the `regular` glass material, the page
 * blurred behind them through `backdrop-filter` with a translucent edge hairline.
 * Null on native and under Refined, so callers keep their solid background.
 *
 * Lumen applies after hydration (the saved style is read in an effect), so
 * the server markup is always the solid chrome.
 */
export function useWebGlassChromeStyle(): ViewStyle | null {
  const chrome = useTreatment("chrome");
  const { theme, scheme } = useTheme();
  if (Platform.OS !== "web" || chrome !== "glass") return null;
  const material = glassMaterials[scheme].regular;
  const edge = glassEdges[scheme];
  return {
    backgroundColor: withAlpha(theme.colors.background, material.fill),
    borderBottomColor: edge.border,
    backdropFilter: `blur(${material.blur}px) saturate(${material.saturate}%)`,
  } as ViewStyle;
}
