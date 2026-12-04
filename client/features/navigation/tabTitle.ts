import { useCallback } from "react";
import { Platform } from "react-native";
import { useFocusEffect, useNavigation } from "expo-router";
import { useTheme, useTreatment } from "@mrmeg/expo-ui/hooks";

import { NAV_DESTINATIONS, type NavDestinationName } from "./navDestinations";

const DEFAULT_TAB = NAV_DESTINATIONS[0];

/** The header title for a tab: its `NAV_DESTINATIONS` label, Explore for anything unknown. */
export function tabTitleFor(name: string | undefined): string {
  return NAV_DESTINATIONS.find((destination) => destination.name === name)?.label ?? DEFAULT_TAB.label;
}

/**
 * Sets the parent stack's header title to this tab's label whenever the tab is
 * focused. The native tab bar (`NativeTabs`) draws no header, so the stack's
 * `(tabs)` screen header is the only top chrome; its table entry starts at
 * "Explore" (the tab the app opens on) and the nested navigator's state does
 * not reach the stack's `options` callback, so each tab screen sets the title
 * itself. Web hides that header (`WEB_SHELL_ALWAYS_HEADERLESS`), where this is
 * harmless.
 *
 * `scrollsUnderHeader`: the tab's root is one scroll view that adjusts its
 * insets (`tabScrollProps`). Under `chrome: "glass"` on iOS its header turns
 * see-through and blurred, and the content scrolls under it; a tab without
 * the flag (Media, whose filters sit above the grid) keeps a solid header.
 */
export function useTabHeaderTitle(name: NavDestinationName, options?: { scrollsUnderHeader?: boolean }): void {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const glassHeader = useGlassTabHeader() && options?.scrollsUnderHeader === true;
  // A transparent header still paints `headerStyle`'s color, so it is cleared too.
  const headerColor = glassHeader ? "transparent" : theme.colors.background;
  useFocusEffect(
    useCallback(() => {
      navigation.getParent()?.setOptions({
        title: tabTitleFor(name),
        ...(Platform.OS === "ios"
          ? {
            headerTransparent: glassHeader,
            // No material: the glow runs on under the title, and iOS 26+ blurs
            // content scrolling under it (the scroll edge effect).
            headerBlurEffect: "none",
            headerStyle: { backgroundColor: headerColor },
          }
          : null),
      });
    }, [navigation, name, glassHeader, headerColor]),
  );
}

/** iOS under `chrome: "glass"`: the `(tabs)` header can be see-through. */
function useGlassTabHeader(): boolean {
  return useTreatment("chrome") === "glass" && Platform.OS === "ios";
}

/**
 * Scroll props for a tab that passes `scrollsUnderHeader`: under a
 * see-through iOS header the scroll view insets its content below the header
 * (and above the tab bar) itself. Empty elsewhere.
 */
export function useTabScrollProps(): { contentInsetAdjustmentBehavior?: "automatic" } {
  return useGlassTabHeader() ? { contentInsetAdjustmentBehavior: "automatic" } : {};
}
