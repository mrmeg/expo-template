import { useEffect } from "react";
import { useTheme } from "../hooks/useTheme";
import { StatusBar as RNStatusBar } from "react-native";

export interface StatusBarProps {
  /**
   * The ink for a screen whose top sits on a fixed color, such as a photo or a
   * brand block, where the theme's ink would not read. Mount it only while that
   * surface is under the status bar: the theme's ink returns when it unmounts.
   * Without it the bar follows the theme.
   *
   * Has no effect on iOS on a screen inside a native stack (Expo Router's
   * `Stack`): that stack picks the ink from the screen's `statusBarStyle`
   * option. Set the option there, with
   * `navigation.setOptions({ statusBarStyle: "light" })`.
   */
  barStyle?: "light-content" | "dark-content";
}

export const StatusBar = ({ barStyle: override }: StatusBarProps = {}) => {
  const { scheme } = useTheme();
  const themed = scheme === "dark" ? "light-content" : "dark-content";

  /**
   * Switching from system theme to light/dark would not properly update the status bar, so it is done imperatively.
   * An override leaves that to the themed bar `UIProvider` mounts.
   */
  useEffect(() => {
    if (override) return;
    RNStatusBar.setBarStyle(themed, true);
  }, [themed, override]);

  return <RNStatusBar barStyle={override ?? themed} animated={override != null} />;
};
