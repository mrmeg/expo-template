import { useCallback } from "react";
import { Platform } from "react-native";
import { useFocusEffect, useNavigation } from "expo-router";
import { useScreenChrome } from "@mrmeg/expo-ui/state";

import { NAV_DESTINATIONS, type NavDestinationName } from "./navDestinations";

const DEFAULT_TAB = NAV_DESTINATIONS[0];

/** The header title for a tab: its `NAV_DESTINATIONS` label, Explore for anything unknown. */
export function tabTitleFor(name: string | undefined): string {
  return NAV_DESTINATIONS.find((destination) => destination.name === name)?.label ?? DEFAULT_TAB.label;
}

/**
 * Sets the parent stack's header title to this tab's label whenever the tab is
 * focused, and reveals the transparent auto-hiding stack header on tab switch.
 * The native tab bar (`NativeTabs`) draws no header, so the stack's `(tabs)`
 * screen header is the only top chrome; its table entry starts at "Explore"
 * and the nested navigator's state does not reach the stack's `options`
 * callback, so each tab screen sets the title itself. Web hides that header
 * (`WEB_SHELL_ALWAYS_HEADERLESS`), where this is harmless.
 */
export function useTabHeaderTitle(name: NavDestinationName, _options?: { scrollsUnderHeader?: boolean }): void {
  const navigation = useNavigation();
  const { revealHeader } = useScreenChrome();
  useFocusEffect(
    useCallback(() => {
      navigation.getParent()?.setOptions({
        title: tabTitleFor(name),
      });
      revealHeader?.();
    }, [navigation, name, revealHeader]),
  );
}

/**
 * Scroll props for a native tab screen: on iOS, `contentInsetAdjustmentBehavior="automatic"`
 * keeps the scroll view's bottom inset clear of the floating native tab bar and
 * links it to iOS 26 `minimizeBehavior="onScrollDown"`. `Screen` subtracts the
 * system `insets.top` that UIKit applies here before adding the transparent
 * header bar height. Empty elsewhere.
 */
export function useTabScrollProps(): { contentInsetAdjustmentBehavior?: "automatic" } {
  return Platform.OS === "ios" ? { contentInsetAdjustmentBehavior: "automatic" } : {};
}
