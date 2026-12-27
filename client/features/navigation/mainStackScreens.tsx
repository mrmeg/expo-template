import type { ComponentProps } from "react";
import { Platform } from "react-native";
import { Stack } from "expo-router";
import { WebBackButton } from "@/client/features/navigation/WebBackButton";
import { APP_PAGES, IS_GALLERY_APP, NAV_DESTINATIONS, stackScreenOf } from "@/client/features/navigation/navDestinations";
import { getDemoLook } from "@/client/showcase/lookReference";
import { BLOCKS, SCREEN_TEMPLATES } from "@/client/showcase/registry";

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
     stack header is the only top chrome and shows at every width. It opens
     on the first tab; each tab screen retitles the header on focus
     through `useTabHeaderTitle`. */
  { name: "(tabs)", options: { headerShown: true, title: NAV_DESTINATIONS[0].label, headerBackTitle: " " } },
  /* App pages that are not tabs, and the gallery's first page once it is not the first tab. */
  ...APP_PAGES.map(({ name, label }) => ({ name: stackScreenOf(name), options: { title: label, ...webHeaderLeft } })),
  ...(IS_GALLERY_APP
    ? []
    : [{ name: "(demos)/library", options: { title: "Explore", ...webHeaderLeft } }]),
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
  /* `blocks/[id]` titles itself with the block's label, for the same reason as
     `components/[id]`; an id the registry doesn't have falls back to "Block". */
  {
    name: "(demos)/blocks/[id]",
    options: ({ route }) => ({
      title:
        BLOCKS.find((block) => block.id === (route.params as { id?: string } | undefined)?.id)?.label ?? "Block",
      ...webHeaderLeft,
    }),
  },
  { name: "(demos)/templates/index", options: { title: "Screen templates", ...webHeaderLeft } },
  /* A template's code. The live screen is a route of its own (`screen-<id>`).
     Titled from the registry for the same reason as `blocks/[id]`. */
  {
    name: "(demos)/templates/[id]",
    options: ({ route }) => ({
      title:
        SCREEN_TEMPLATES.find((template) => template.id === (route.params as { id?: string } | undefined)?.id)
          ?.label ?? "Screen template",
      ...webHeaderLeft,
    }),
  },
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
  { name: "(demos)/looks/themed-showcase", options: { title: "Themed showcase", ...webHeaderLeft } },
  { name: "(demos)/looks/surface-lab", options: { title: "Surface lab", ...webHeaderLeft } },
  /* Draws its own floating glass header over the content. */
  { name: "(demos)/looks/material-lab", options: { headerShown: false } },
  { name: "(demos)/media-lab", options: { title: "Media lab", ...webHeaderLeft, ...edgeBackSwipeOnly } },
  { name: "(demos)/developer", options: { title: "Developer tools", ...webHeaderLeft } },
  { name: "(demos)/server-alpha/index", options: { title: "Server alpha", ...webHeaderLeft } },
  { name: "(demos)/server-alpha/[example]", options: { title: "Server pattern", ...webHeaderLeft } },
  /* The screen retitles itself in the app's language (`tasks.title`). */
  { name: "(demos)/tasks", options: { title: "Tasks", ...webHeaderLeft } },
  { name: "(demos)/form-demo", options: { title: "Form validation", ...webHeaderLeft } },
  { name: "(demos)/auth-demo", options: { title: "Auth demo", ...webHeaderLeft } },
  { name: "(demos)/onboarding", options: { headerShown: false } },
  { name: "(demos)/detail-hero", options: { headerShown: false } },
  { name: "(demos)/screen-settings", options: { title: "Settings screen", ...webHeaderLeft } },
  { name: "(demos)/screen-profile", options: { title: "Profile screen", ...webHeaderLeft } },
  { name: "(demos)/screen-list", options: { title: "List screen", ...webHeaderLeft } },
  { name: "(demos)/screen-pricing", options: { title: "Pricing screen", ...webHeaderLeft } },
  { name: "(demos)/screen-welcome", options: { headerShown: false } },
  { name: "(demos)/screen-card-grid", options: { title: "Card grid screen", ...webHeaderLeft } },
  { name: "(demos)/screen-chat", options: { title: "Chat screen", ...webHeaderLeft } },
  { name: "(demos)/screen-dashboard", options: { title: "Dashboard screen", ...webHeaderLeft } },
  { name: "(demos)/screen-form", options: { title: "Form screen", ...webHeaderLeft } },
  { name: "(demos)/screen-notifications", options: { title: "Notifications screen", ...webHeaderLeft } },
  { name: "(demos)/screen-search", options: { title: "Search results screen", ...webHeaderLeft } },
  { name: "(demos)/screen-error", options: { title: "Error screen", ...webHeaderLeft } },
  { name: "(demos)/screen-faq", options: { title: "FAQ screen", ...webHeaderLeft } },
  { name: "(demos)/screen-hero", options: { title: "Hero screen", ...webHeaderLeft } },
  { name: "(demos)/screen-stats", options: { title: "Stats screen", ...webHeaderLeft } },
  { name: "(demos)/screen-testimonials", options: { title: "Testimonials screen", ...webHeaderLeft } },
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
const WEB_SHELL_RAIL_HEADERLESS = new Set<string>([
  "(demos)/components/index",
  "(demos)/blocks/index",
  "(demos)/templates/index",
  "(demos)/looks/index",
  "(demos)/library",
  ...APP_PAGES.map(({ name }) => stackScreenOf(name)),
]);

const WEB_SHELL_ALWAYS_HEADERLESS = new Set<string>(["(tabs)"]);

/**
 * Whether the web shell hides this screen's stack header. `railDocks` is
 * `useNavRailDocks()`. A gallery index without its header shows a
 * `PageHeading` instead.
 */
export function isWebHeaderHidden(name: string, railDocks: boolean): boolean {
  return WEB_SHELL_ALWAYS_HEADERLESS.has(name) || (railDocks && WEB_SHELL_RAIL_HEADERLESS.has(name));
}

/**
 * Native stack routes whose primary content sits behind the header at rest
 * (inverted lists, bottom-anchored or pre-scrolled feeds). They keep the
 * header's full-strength backdrop on from frame 0 and never auto-hide.
 */
export const NATIVE_HEADER_PINNED_BACKDROP_ROUTES = new Set<string>([
  "(demos)/screen-chat",
]);
