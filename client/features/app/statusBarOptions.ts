import { Platform } from "react-native";

type Scheme = "light" | "dark";

/**
 * The root stack's status bar option: the clock and icons in the ink the
 * app's theme needs.
 *
 * On iOS the native stack decides that ink. A screen that does not name one
 * gets the phone's own light or dark setting, even when the app's theme is the
 * other one and its window says so, which left black icons on a dark page. Set
 * on the root stack it covers every screen below it, and a screen can still
 * set its own over a photo. Android follows the kit's `StatusBar` instead.
 */
export function statusBarOptions(scheme: Scheme): { statusBarStyle?: Scheme } {
  if (Platform.OS !== "ios") return {};
  return { statusBarStyle: scheme === "dark" ? "light" : "dark" };
}
