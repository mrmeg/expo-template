import React, { useState, type PropsWithChildren, type ReactNode } from "react";
import { Platform, Pressable, View, type ViewStyle } from "react-native";
import { usePathname } from "expo-router";
import { Drawer } from "@mrmeg/expo-ui/components/Drawer";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import { useHydrated, useTheme, useTreatment, withAlpha } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles, targetSlopFor, WebHitTarget } from "@mrmeg/expo-ui/lib";
import { spacing, type Theme } from "@mrmeg/expo-ui/constants";

import { DrawerNavContent } from "@/client/features/navigation/DrawerNavContent";
import { useNavRailDocks, WEB_NAV_RAIL_WIDTH } from "@/client/features/navigation/navRail";
import { useWebGlassChromeStyle } from "@/client/features/navigation/webGlassChrome";
import {
  useWebPageScroll,
  WEB_TOP_BAR_HIDDEN_ATTRIBUTE,
} from "@/client/features/navigation/webPageScroll";
import {
  detectNavRailCollapsedFromRequestScope,
  navRailCookieString,
  parseNavRailCollapsedCookie,
} from "@/shared/ssrNavRail";

/**
 * Web navigation shell (mockups/01–04 + 05-mobile.html frame 5).
 *
 * Above the breakpoint it docks the library `Drawer` as a persistent left
 * rail beside the content pane; below it, a slim top bar (hamburger +
 * wordmark) opens the same drawer as the animated overlay with a scrim.
 * Native never renders this component — the surface mapping is
 * native app = tabs, mobile web = overlay, desktop web = rail
 * (mockups/05-mobile.html "Surfaces").
 *
 * Breakpoint: anything wider than a phone (`useNavRailDocks`,
 * width > SCREEN_SIZES.SMALL = 768) can dock the rail. The hook is SSR-aware,
 * so the server and the first client render pick the same mode and hydration
 * doesn't flash between them.
 *
 * The rail starts open and its header carries a sidebar toggle. Collapsing it
 * swaps in the same slim top bar the overlay mode uses, whose toggle docks the
 * rail again. The choice persists in a cookie (`shared/ssrNavRail.ts`) so the
 * server renders the remembered state on the next load.
 *
 * Web document scrolling (`<UIProvider webDocumentScroll>`, see
 * docs/server-guide.md): the page scrolls, not the pane, so the shell's chrome
 * is sticky instead of being outside a scroll view. `WEB_NAV_SHELL_CSS` below
 * keeps the top bar and the stack headers at the top of the window and the
 * rail at the window's height; at phone width the top bar and the headers
 * under it slide away on scroll down and return on any scroll up
 * (`useWebPageScroll`, which also restores each screen's offset on back).
 */

/**
 * The top bar's height: `spacing.sm` above and below the 36 pt button, plus
 * its 1 px bottom border. Fixed, because the sticky stack headers sit right
 * under it and the stylesheet below offsets them by exactly this much.
 */
export const WEB_TOP_BAR_HEIGHT = spacing.sm * 2 + 36 + 1;

/**
 * On a hidden element at the top of each stack screen's content when the
 * screen shows an opaque header: the stylesheet finds that screen's header as
 * the element just before the content. Set by {@link webStackScreenLayout}.
 */
export const WEB_STACK_HEADER_ATTRIBUTE = "data-web-stack-header";

const markerStyles = {
  hidden: { display: "none" },
} as const;

/**
 * The web stack's `screenLayout`: marks each screen whose header should stick
 * (shown, not `headerTransparent`). A transparent header floats over its
 * content (`position: absolute`), so it is left as the stack draws it. The
 * marker always renders in the same place, before the screen, so a change of
 * options never remounts the screen.
 */
export function webStackScreenLayout({
  children,
  options,
}: {
  children: ReactNode;
  options: { headerShown?: boolean; headerTransparent?: boolean | { web?: boolean } };
}) {
  // `headerTransparent` may be set per platform; this layout only runs on web.
  const transparent =
    typeof options.headerTransparent === "object" ? !!options.headerTransparent.web : !!options.headerTransparent;
  const sticky = options.headerShown !== false && !transparent;
  return (
    <>
      {sticky ? <View style={markerStyles.hidden} {...({ dataSet: { webStackHeader: "sticky" } } as object)} /> : null}
      {children}
    </>
  );
}

/** Test IDs the stylesheet anchors on. App-set, never react-native-web's class names. */
export const WEB_NAV_TEST_IDS = {
  overlayShell: "web-nav-shell-overlay",
  collapsedShell: "web-nav-shell-collapsed",
  railShell: "web-nav-shell-rail",
  rail: "web-nav-rail",
  topBar: "web-nav-top-bar",
  pane: "web-nav-pane",
} as const;

const byTestId = (id: string) => `[data-testid="${id}"]`;

/**
 * Sticky chrome for web document scrolling.
 *
 * - The top bar sticks to the top of the window. In overlay mode it slides
 *   away while `<html>` carries `data-web-top-bar="hidden"`.
 * - A stack header is the element just before its screen's content, and the
 *   content's first box holds the marker {@link webStackScreenLayout} renders
 *   for a screen whose header sticks (`header + content > container >
 *   marker`, the web native stack's structure; `webNavShell.structure.test.ts`
 *   fails if an expo-router upgrade changes it). Headerless and
 *   `headerTransparent` screens have no marker. Headers stick under the top
 *   bar when there is one, and in overlay mode slide away with it.
 * - Keyboard focus keeps the chrome on screen: a top bar holding
 *   `:focus-visible` does not slide, and a header holding it slides only as
 *   far as the top bar's height, to the top of the window, both at once with
 *   no transition, so the browser never finds the focused control off screen
 *   and scrolls the page to it. This has to be CSS: Chromium scrolls a
 *   focused control into view before `focusin` reaches any script. Each
 *   `:has()` here has the top bar or a header as its subject, never the shell:
 *   the shell holds the whole app, so a `:has()` on it made every DOM change
 *   restyle all of it.
 * - The docked rail stays at the window's height while the page scrolls.
 * - Reduced motion: no slide, the bar just goes.
 *
 * Every selector starts at `#root`: react-native-web's own view class sets
 * `position: relative` with one class's specificity, and its stylesheet comes
 * after hoisted resources in <head>, so a bare attribute selector would lose
 * the tie.
 */
export function getWebNavShellCss(): string {
  const overlay = `#root ${byTestId(WEB_NAV_TEST_IDS.overlayShell)}`;
  const collapsed = `#root ${byTestId(WEB_NAV_TEST_IDS.collapsedShell)}`;
  const rail = `#root ${byTestId(WEB_NAV_TEST_IDS.railShell)}`;
  const topBar = byTestId(WEB_NAV_TEST_IDS.topBar);
  const header = `div:has(+ div > div > [${WEB_STACK_HEADER_ATTRIBUTE}="sticky"])`;
  const hidden = `html[${WEB_TOP_BAR_HIDDEN_ATTRIBUTE}="hidden"]`;
  const keyboard = ":has(:focus-visible)";
  const slide = "transition:transform 200ms cubic-bezier(0.2,0,0,1)";
  return [
    `#root ${topBar}{position:sticky;top:0;z-index:20;${slide}}`,
    `#root ${header}{position:sticky;top:0;z-index:10;${slide}}`,
    `${overlay} ${header},${collapsed} ${header}{top:${WEB_TOP_BAR_HEIGHT}px}`,
    `${hidden} #root ${topBar}:not(${keyboard}){transform:translateY(-100%)}`,
    `${hidden} ${rail} ${header}:not(${keyboard}){transform:translateY(-100%)}`,
    `${hidden} ${overlay} ${header}:not(${keyboard}),${hidden} ${collapsed} ${header}:not(${keyboard}){transform:translateY(calc(-100% - ${WEB_TOP_BAR_HEIGHT}px))}`,
    `${hidden} ${overlay} ${header}${keyboard},${hidden} ${collapsed} ${header}${keyboard}{transform:translateY(-${WEB_TOP_BAR_HEIGHT}px)}`,
    `#root ${topBar}${keyboard},#root ${header}${keyboard}{transition:none}`,
    `#root ${byTestId(WEB_NAV_TEST_IDS.rail)}{position:sticky;top:0;align-self:flex-start;height:100vh;height:100dvh}`,
    `@media (prefers-reduced-motion:reduce){#root ${topBar},#root ${header}{transition:none}}`,
  ].join("\n");
}

/**
 * The stylesheet as a React 19 style resource: hoisted into <head> by the
 * server render and deduped by `href` on the client, so the first paint has it
 * and hydration has nothing to compare. Web only.
 */
function WebNavShellStyles() {
  if (Platform.OS !== "web") return null;
  return (
    <style href="web-nav-shell" precedence="app">
      {getWebNavShellCss()}
    </style>
  );
}

function Wordmark() {
  const { theme } = useTheme();
  const glassChrome = useTreatment("chrome") === "glass";
  const styles = themedStyles(theme);
  return (
    <View style={styles.wordmark}>
      <View
        style={[
          styles.wordmarkDot,
          glassChrome
            ? ({ boxShadow: `0px 0px 8px ${withAlpha(theme.colors.accent, 0.55)}` } as ViewStyle)
            : null,
        ]}
      />
      <SansSerifBoldText size="base" style={styles.wordmarkText}>@mrmeg/expo-ui</SansSerifBoldText>
    </View>
  );
}

/**
 * The visitor's rail, from its cookie. The server reads the request's. The browser's
 * first render reads what the HTML was made with (`data-ssr-rail`, app/+html.tsx),
 * which for a prerendered page is not this visitor's cookie, and the cookie from the
 * next render on.
 */
function readNavRailCollapsed(hydrated: boolean): boolean {
  if (typeof document === "undefined") return detectNavRailCollapsedFromRequestScope();
  const stamped = document.documentElement.dataset.ssrRail;
  if (!hydrated && stamped) return stamped === "collapsed";
  return parseNavRailCollapsedCookie(document.cookie);
}

function TopBar({
  onOpen,
  icon,
  accessibilityLabel,
  testID,
}: {
  onOpen: () => void;
  icon: "menu" | "panel-left";
  accessibilityLabel: string;
  testID: string;
}) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const glass = useWebGlassChromeStyle();
  return (
    <View style={[styles.topbar, glass]} testID={WEB_NAV_TEST_IDS.topBar}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        hitSlop={targetSlopFor(MENU_BUTTON_SIZE)}
        style={styles.menuButton}
      >
        <Icon name={icon} size={18} color={theme.colors.text} />
        <WebHitTarget insets={targetSlopFor(MENU_BUTTON_SIZE)} />
      </Pressable>
      <Wordmark />
    </View>
  );
}

export function WebNavShell({ children }: PropsWithChildren) {
  const canDock = useNavRailDocks();
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const hydrated = useHydrated();
  const [railChoice, setRailChoice] = useState<boolean | null>(null);
  const railCollapsed = railChoice ?? readNavRailCollapsed(hydrated);

  const setRailCollapsedPersisted = (collapsed: boolean) => {
    setRailChoice(collapsed);
    if (typeof document !== "undefined") document.cookie = navRailCookieString(collapsed);
  };

  // Close the overlay when the route changes: items call `onNavigate`, but
  // this also covers browser back/forward while the drawer is open. Adjusted
  // during render (React's "reset state when a prop changes" pattern) instead
  // of in an effect, which also keeps the new route from painting once with
  // the drawer still open.
  const [drawerPathname, setDrawerPathname] = useState(pathname);
  if (drawerPathname !== pathname) {
    setDrawerPathname(pathname);
    setDrawerOpen(false);
  }

  // Per-route scroll offsets and hide-on-scroll for the top bar and sticky
  // stack headers; both act only when the document scrolls (see webPageScroll.ts).
  useWebPageScroll({ autoHideTopBar: true, pinned: drawerOpen, revealZone: WEB_TOP_BAR_HEIGHT });

  // Docked rail, collapsed rail, or phone overlay. Above SCREEN_SIZES.SMALL
  // the sidebar can dock beside the content; it starts docked and the header
  // toggle collapses it to a top bar whose button docks it again.
  if (canDock && railCollapsed) {
    return (
      <View style={styles.overlayRoot} testID={WEB_NAV_TEST_IDS.collapsedShell}>
        <WebNavShellStyles />
        <TopBar
          onOpen={() => setRailCollapsedPersisted(false)}
          icon="panel-left"
          accessibilityLabel="Open sidebar"
          testID="web-nav-rail-open"
        />
        <View style={styles.pane} testID={WEB_NAV_TEST_IDS.pane}>{children}</View>
      </View>
    );
  }

  if (canDock) {
    return (
      <View style={styles.railRow} testID={WEB_NAV_TEST_IDS.railShell}>
        <WebNavShellStyles />
        {/* The library rail's own collapse would leave a 72px icon strip; the
            nav content isn't built for that, so collapsing swaps the whole
            rail for the top bar instead and the rail stays pinned expanded. */}
        <Drawer
          variant="rail"
          side="left"
          expanded
          expandOnHover={false}
          collapsedWidth={WEB_NAV_RAIL_WIDTH}
          expandedWidth={WEB_NAV_RAIL_WIDTH}
        >
          <Drawer.Content testID={WEB_NAV_TEST_IDS.rail}>
            <DrawerNavContent
              onToggleSidebar={() => setRailCollapsedPersisted(true)}
              toggleSidebarLabel="Close sidebar"
            />
          </Drawer.Content>
        </Drawer>
        <View style={styles.pane} testID={WEB_NAV_TEST_IDS.pane}>{children}</View>
      </View>
    );
  }

  return (
    <View style={styles.overlayRoot} testID={WEB_NAV_TEST_IDS.overlayShell}>
      <WebNavShellStyles />
      <TopBar
        onOpen={() => setDrawerOpen(true)}
        icon="menu"
        accessibilityLabel="Open navigation"
        testID="web-nav-menu-button"
      />
      <View style={styles.pane} testID={WEB_NAV_TEST_IDS.pane}>{children}</View>
      <Drawer
        variant="overlay"
        side="left"
        width={WEB_NAV_RAIL_WIDTH}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      >
        <Drawer.Content style={styles.overlayContent} testID="web-nav-overlay">
          <DrawerNavContent
            onNavigate={() => setDrawerOpen(false)}
          />
        </Drawer.Content>
      </Drawer>
    </View>
  );
}

/** The menu button's drawn square; its target reaches `spacing.touchTarget` (`WebHitTarget`). */
const MENU_BUTTON_SIZE = 36;

const createStyles = (theme: Theme) =>
  ({
    railRow: {
      flex: 1,
      flexDirection: "row",
      backgroundColor: theme.colors.background,
    },
    overlayRoot: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    pane: {
      flex: 1,
      minWidth: 0,
    },
    topbar: {
      height: WEB_TOP_BAR_HEIGHT,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
      backgroundColor: theme.colors.background,
    },
    menuButton: {
      width: MENU_BUTTON_SIZE,
      height: MENU_BUTTON_SIZE,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: spacing.radiusSm,
    },
    wordmark: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
    },
    wordmarkDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.accent,
    },
    wordmarkText: {
      color: theme.colors.text,
    },
    overlayContent: {
      padding: 0,
    },
  }) as const;

const themedStyles = createThemedStyles(createStyles);
