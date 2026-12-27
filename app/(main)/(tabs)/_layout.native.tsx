import { Platform } from "react-native";
import { useIsFocused } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useNotificationOffset, useTheme, useTreatment, withAlpha } from "@mrmeg/expo-ui/hooks";
import { NAV_DESTINATIONS } from "@/client/features/navigation/navDestinations";
import { TAB_ICONS } from "@/client/tabIcons.generated";
import { useNativeTabBarOffset } from "@/client/features/navigation/tabBarMetrics";
import { useKeyboardVisible } from "@/client/features/keyboard/platform";

/**
 * Primary navigation for the main app destinations, on iOS and Android.
 *
 * A single `<NativeTabs>` navigator renders the platform-native tab bar
 * (`UITabBar` on iOS, `BottomNavigationView` on Android). Web never loads this
 * file: the `.native` extension makes Expo Router pick the sibling `_layout.tsx`
 * there (a plain stack inside the drawer shell), and `metro.config.js` resolves
 * it to an empty module in web bundles, so NativeTabs' web implementation (Radix
 * Tabs), the tab PNGs, and its stylesheet stay out of the web export.
 *
 * Destinations come from the shared `NAV_DESTINATIONS` list. Each icon is a
 * template PNG rasterized from the same Lucide glyph `Icon` draws in the rail
 * (`tabIcons` in `client/icons.json`, `bun run icons:tabs`), so both surfaces
 * show identical geometry. The platform tints it: iOS renders `src` as a
 * template image, and Android applies the default and selected `iconColor`.
 *
 * Colors are derived from `useTheme()` inside this component so they re-render on
 * theme toggle — important because `babel-plugin-react-compiler` (via
 * `babel-preset-expo`) can otherwise memoize and freeze the tab bar's colors.
 */
export default function TabLayout() {
  const { theme } = useTheme();
  const glassChrome = useTreatment("chrome") === "glass";

  // Hide the tab bar while the keyboard is open. On iOS 26 the floating tab
  // bar otherwise rides above the keyboard and collides with the autofill
  // accessory; on Android the resize keyboard mode pushes it up the same way.
  // Reveal only after keyboard dismissal completes: a transient hide/show
  // during input focus handoff must not trigger tab-bar layout mid-transition.
  const keyboardVisible = useKeyboardVisible();

  // Bottom toasts (`notify(..., { position: "bottom" })`) render in the root
  // layout, above this navigator, so tell them where the tab bar ends. While
  // the bar is hidden behind the keyboard, or a pushed screen covers the tabs
  // (this layout stays mounted under it), the toast returns to the inset.
  const tabBarOffset = useNativeTabBarOffset();
  const tabsFocused = useIsFocused();
  useNotificationOffset(keyboardVisible || !tabsFocused ? null : { bottom: tabBarOffset });

  // On Android the selected icon is drawn on top of the accent indicator
  // pill, so it must use the accent's *contrast* color — accent-on-accent
  // renders the icon invisible. iOS has no pill, so the icon sits on the bar
  // itself: the accent fill is too light to read there (2.5:1 on white), and
  // `link` is the theme's accent step for text and icons on a surface.
  const selectedIconColor =
    Platform.OS === "android"
      ? theme.colors.accentForeground
      : theme.colors.link;

  return (
    <NativeTabs
      hidden={keyboardVisible}
      // iOS 26+: collapse the tab bar while scrolling down, re-expand on
      // scroll up. No-op on Android, where native tabs stay static.
      minimizeBehavior="onScrollDown"
      iconColor={{
        default: theme.colors.mutedForeground,
        selected: selectedIconColor,
      }}
      labelStyle={{
        default: { color: theme.colors.mutedForeground },
        // The label sits on the bar on both platforms (under the pill on
        // Android), so it takes `link`, not the accent fill.
        selected: { color: theme.colors.link },
      }}
      // Lumen (`chrome: "glass"`): iOS keeps its own material, Liquid Glass on
      // iOS 26, which a solid color would flatten. Android has no blur here.
      backgroundColor={glassChrome && Platform.OS === "ios" ? undefined : theme.colors.card}
      // Android: accent indicator pill + always-visible labels (Material's
      // default "auto" hides unselected labels at 4+ tabs, which reads as
      // missing icons/uneven spacing). All ignored on other platforms.
      //
      // `rippleColor` is the press ripple, which spreads over the pill on
      // every tab switch. Expo Router fills any Android tab color left unset
      // from the phone's wallpaper palette (Material You), so an unset ripple
      // flashed the wallpaper's primary, brown on a tan wallpaper, across the
      // accent pill. The foreground at 12% is Material's own pressed strength
      // and reads on both the bar and the pill, in light and dark.
      {...(Platform.OS === "android"
        ? {
          indicatorColor: theme.colors.accent,
          rippleColor: withAlpha(theme.colors.foreground, 0.12),
          labelVisibilityMode: "labeled" as const,
        }
        : null)}
    >
      {NAV_DESTINATIONS.map((destination) => (
        <NativeTabs.Trigger key={destination.name} name={destination.name}>
          <NativeTabs.Trigger.Label>{destination.label}</NativeTabs.Trigger.Label>
          {destination.icon ? (
            <NativeTabs.Trigger.Icon src={TAB_ICONS[destination.icon]} renderingMode="template" />
          ) : null}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
