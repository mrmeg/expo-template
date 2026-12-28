import type { TabIconName } from "@/client/tabIcons.generated";

/**
 * The app's tabs and the pages beside them: one list for the native tab bar,
 * the web sidebar and the screen titles, so they never drift apart.
 *
 * Name two to four tabs for what the app holds ("Tools", "Loans"), not for
 * parts of an app ("Home", "Dashboard", "Profile"). A house over the word Home
 * is the first thing that makes an app look generated. The first tab shows
 * something real or only a word. The rule in full is in docs/brand.md, Tabs.
 *
 * `bun run init --tabs "Tools,Loans"` writes this file with your own tabs.
 */

/**
 * Tab icon names: the `tabIcons` in `client/icons.json`. The native tab bar
 * draws the PNG `bun run icons:tabs` rasterized from the glyph.
 */
export type NavIconName = TabIconName;

export interface NavDestination {
  /** Route key inside the `(tabs)` navigator, which is also its file name. */
  name: string;
  /** Display label: the tab, the header title and the sidebar row. */
  label: string;
  /**
   * The tab's icon on iOS and Android. A name missing from `tabIcons` is a
   * type error here instead of a blank tab glyph. Leave it out for a tab that
   * is only a word.
   */
  icon?: NavIconName;
}

export const NAV_DESTINATIONS: readonly NavDestination[] = [
  { name: "index", label: "Explore", icon: "compass" },
  { name: "media", label: "Media", icon: "image" },
  { name: "profile", label: "Profile", icon: "user" },
  { name: "settings", label: "Settings", icon: "settings" },
];

export interface AppPage {
  name: string;
  label: string;
  /** No row in the sidebar or on the last tab: only a link reaches it. */
  unlisted?: boolean;
}

/**
 * App pages that are not tabs. Their route files are in `app/(main)/(pages)/`,
 * at the same addresses a tab would have, and the stack pushes them.
 */
export const APP_PAGES: readonly AppPage[] = [];

/** Where the component gallery's first page is: "/" while Explore is the first tab. */
export const GALLERY_HOME: "/" | "/library" = "/";

/**
 * Whether this is still the template's own app, which opens on the component
 * gallery. An app with tabs of its own shows the gallery in development only.
 */
export const IS_GALLERY_APP = (GALLERY_HOME as string) === "/";

export function isTab(name: string): boolean {
  return NAV_DESTINATIONS.some((destination) => destination.name === name);
}

/** The address of a tab or a page. */
export function destinationHref(name: string): string {
  return name === "index" ? "/" : `/${name}`;
}

/** The screen's name in `MAIN_STACK_SCREENS`: the tabs share one entry. */
export function stackScreenOf(name: string): string {
  return isTab(name) ? "(tabs)" : `(pages)/${name}`;
}
