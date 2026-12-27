import { useCallback } from "react";
import { Platform } from "react-native";
import { useFocusEffect, useNavigation } from "expo-router";
import type { ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { useScreenChrome } from "@mrmeg/expo-ui/state";

import { APP_PAGES, isTab, NAV_DESTINATIONS } from "./navDestinations";

const DEFAULT_TAB = NAV_DESTINATIONS[0];

/** The title of a tab or an app page: its label, the first tab's for anything unknown. */
export function tabTitleFor(name: string | undefined): string {
  return (
    [...NAV_DESTINATIONS, ...APP_PAGES].find((destination) => destination.name === name)?.label ?? DEFAULT_TAB.label
  );
}

/**
 * Sets the parent stack's header title to this tab's label whenever the tab is
 * focused, and reveals the transparent auto-hiding stack header on tab switch.
 * The native tab bar (`NativeTabs`) draws no header, so the stack's `(tabs)`
 * screen header is the only top chrome; its table entry starts at the first tab's label
 * and the nested navigator's state does not reach the stack's `options`
 * callback, so each tab screen sets the title itself. Web hides that header
 * (`isWebHeaderHidden`), where this is harmless. A screen that is a stack page
 * instead (`APP_PAGES`) has a header of its own, so nothing happens there.
 */
export function useTabHeaderTitle(name: string | null, _options?: { scrollsUnderHeader?: boolean }): void {
  const navigation = useNavigation();
  const { revealHeader } = useScreenChrome();
  useFocusEffect(
    useCallback(() => {
      if (name === null || !isTab(name)) return;
      navigation.getParent()?.setOptions({
        title: tabTitleFor(name),
      });
      revealHeader?.();
    }, [navigation, name, revealHeader]),
  );
}

/** The bottom inset a screen owns: none above a tab bar, its own on a stack page. */
export function tabScreenEdges(name: string): ScreenEdges {
  return isTab(name) ? [] : ["bottom"];
}

/**
 * Scroll props for a native tab screen: on iOS, `contentInsetAdjustmentBehavior="automatic"`
 * keeps the scroll view's bottom inset clear of the floating native tab bar and
 * links it to iOS 26 `minimizeBehavior="onScrollDown"`. `Screen` subtracts the
 * system `insets.top` that UIKit applies here before adding the transparent
 * header bar height. Empty elsewhere, and for a screen that is not a tab.
 */
export function useTabScrollProps(name: string | null): { contentInsetAdjustmentBehavior?: "automatic" } {
  return Platform.OS === "ios" && name !== null && isTab(name) ? { contentInsetAdjustmentBehavior: "automatic" } : {};
}
