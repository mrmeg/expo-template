import type { ComponentProps } from "react";
import { Platform } from "react-native";
import { Stack } from "expo-router";
import { WebBackButton } from "@/client/features/navigation/WebBackButton";
import { getDemoLook } from "@/client/showcase/lookReference";

const isWeb = Platform.OS === "web";
const webHeaderLeft = isWeb
  ? { headerLeft: () => <WebBackButton /> }
  : {};

/**
 * For screens with a horizontal drag control (`MediaScrubber` in custom
 * `Video` controls and `AudioPlayer`, `Slider`). On iOS 26 the native stack
 * turns on UIKit's full-width back swipe by default, and a JS `PanResponder`
 * cannot stop it, so seeking pops the screen. This keeps the edge swipe only.
 */
const edgeBackSwipeOnly = { fullScreenGestureEnabled: false };

type StackScreenOptions = ComponentProps<typeof Stack.Screen>["options"];

export interface MainStackScreen {
  name: string;
  options: StackScreenOptions;
}

/**
 * The `(main)` stack's screen list, shared by the native layout
 * (`MainLayout.tsx`) and the web drawer-shell layout (`WebMainLayout.tsx`).
 * One source of truth so a screen added for native can't silently miss the
 * web stack (or vice versa) — the two layouts differ only in the chrome they
 * wrap around this list, never in the list itself.
 */
export const MAIN_STACK_SCREENS: readonly MainStackScreen[] = [
  /* The `(tabs)` group uses a native tab bar (see (tabs)/_layout.tsx), so the
     stack header is the only top chrome and shows at every width. "Explore" is
     the tab the app opens on; each tab screen retitles the header on focus
     through `useTabHeaderTitle`. */
  { name: "(tabs)", options: { headerShown: true, title: "Explore", headerBackTitle: " " } },
  /* Three-scale galleries. `components/[id]` titles itself from the URL here:
     its screen body loads in a lazy chunk, and until then nothing else has set
     a title, so the header would show the route name. The screen still sets its
     own title once it mounts, for an id the registry doesn't have. */
  { name: "(demos)/components/index", options: { title: "Components", ...webHeaderLeft } },
  {
    name: "(demos)/components/[id]",
    options: ({ route }) => ({
      title: (route.params as { id?: string } | undefined)?.id ?? "Component",
      ...webHeaderLeft,
      ...edgeBackSwipeOnly,
    }),
  },
  { name: "(demos)/blocks/index", options: { title: "Blocks", ...webHeaderLeft } },
  { name: "(demos)/templates/index", options: { title: "Screen Templates", ...webHeaderLeft } },
  { name: "(demos)/looks/index", options: { title: "Looks", ...webHeaderLeft } },
  /* `looks/[id]` titles itself with the look's name for the same reason as
     `components/[id]`; an id the list doesn't have falls back to "Look". */
  {
    name: "(demos)/looks/[id]",
    options: ({ route }) => ({
      title: getDemoLook((route.params as { id?: string } | undefined)?.id)?.look.name ?? "Look",
      ...webHeaderLeft,
    }),
  },
  /* The styling tools live under Looks. Static segments win over `[id]`. */
  { name: "(demos)/looks/themed-showcase", options: { title: "Themed Showcase", ...webHeaderLeft } },
  { name: "(demos)/looks/surface-lab", options: { title: "Surface Lab", ...webHeaderLeft } },
  /* Draws its own floating glass header over the content. */
  { name: "(demos)/looks/material-lab", options: { headerShown: false } },
  { name: "(demos)/media-lab", options: { title: "Media Lab", ...webHeaderLeft, ...edgeBackSwipeOnly } },
  { name: "(demos)/developer", options: { title: "Developer Tools", ...webHeaderLeft } },
  { name: "(demos)/server-alpha/index", options: { title: "Server Alpha", ...webHeaderLeft } },
  { name: "(demos)/server-alpha/[example]", options: { title: "Server Pattern", ...webHeaderLeft } },
  /* The screen retitles itself in the app's language (`tasks.title`). */
  { name: "(demos)/tasks", options: { title: "Tasks", ...webHeaderLeft } },
  { name: "(demos)/form-demo", options: { title: "Form Validation", ...webHeaderLeft } },
  { name: "(demos)/auth-demo", options: { title: "Auth Demo", ...webHeaderLeft } },
  { name: "(demos)/onboarding", options: { headerShown: false } },
  { name: "(demos)/detail-hero", options: { headerShown: false } },
  { name: "(demos)/screen-settings", options: { title: "Settings Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-profile", options: { title: "Profile Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-list", options: { title: "List Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-pricing", options: { title: "Pricing Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-welcome", options: { headerShown: false } },
  { name: "(demos)/screen-card-grid", options: { title: "Card Grid Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-chat", options: { title: "Chat Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-dashboard", options: { title: "Dashboard Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-form", options: { title: "Form Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-notifications", options: { title: "Notifications Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-search", options: { title: "Search Results Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-error", options: { title: "Error Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-faq", options: { title: "FAQ Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-hero", options: { title: "Hero Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-stats", options: { title: "Stats Screen", ...webHeaderLeft } },
  { name: "(demos)/screen-testimonials", options: { title: "Testimonials Screen", ...webHeaderLeft } },
] as const;

/**
 * Screens whose stack header the web drawer shell replaces.
 *
 * These are exactly the drawer's own destinations (mockups 01–04 render them
 * with no top bar — the drawer IS their chrome). `(tabs)` loses its header at
 * every web width: on desktop the rail replaces it, and below the breakpoint
 * the shell's own top bar (hamburger + wordmark) already occupies that slot.
 * The gallery indexes (components, blocks, templates, looks) keep their header
 * below the breakpoint, where it is the only thing carrying the page title and
 * the back affordance.
 * Everything deeper (component detail, demo screens) keeps its header at all
 * widths — the drawer doesn't link there, so the header's back button is the
 * only way home that isn't the browser's.
 */
export const WEB_SHELL_RAIL_HEADERLESS = new Set<string>([
  "(demos)/components/index",
  "(demos)/blocks/index",
  "(demos)/templates/index",
  "(demos)/looks/index",
]);

export const WEB_SHELL_ALWAYS_HEADERLESS = new Set<string>(["(tabs)"]);
