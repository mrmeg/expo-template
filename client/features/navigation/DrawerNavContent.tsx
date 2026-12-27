import React from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { Link, usePathname, useGlobalSearchParams, useRouter } from "expo-router";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles, targetSlopFor, WebHitTarget } from "@mrmeg/expo-ui/lib";
import { spacing, type Theme } from "@mrmeg/expo-ui/constants";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";

import { requestExploreSearch } from "@/client/features/navigation/exploreSearch";
import {
  APP_PAGES,
  destinationHref,
  GALLERY_HOME,
  IS_GALLERY_APP,
  NAV_DESTINATIONS,
} from "@/client/features/navigation/navDestinations";
import { linkPressableStyle } from "@/client/features/navigation/linkPressableStyle";
import { Wordmark } from "@/client/features/navigation/Wordmark";
import {
  ALL_CATEGORIES,
  COMPONENT_CATEGORIES,
  COMPONENT_CATEGORY_LABELS,
  SHOWCASE_ROUTES,
  blockDetailRoute,
  componentDetailRoute,
  countByCategory,
  groupComponentsByCategory,
} from "@/client/showcase/filters";
import { DEMO_LOOKS } from "@/client/showcase/looks";
import {
  BLOCKS,
  COMPONENTS,
  SCREEN_TEMPLATES,
  getBlockCount,
  getComponentCount,
} from "@/client/showcase/registry";

/** Drawn squares of the sidebar toggle and the theme button; `WebHitTarget` grows their targets. */
const SIDEBAR_TOGGLE_SIZE = 32;
const THEME_BUTTON_SIZE = 30;

/**
 * The drawer's navigation content — one component rendered by both shell
 * modes (desktop rail and mobile-web overlay), so the two can never disagree
 * about what the app's navigation is. Mirrors the mockups' drawer
 * (mockups/01-home.html `<aside class="drawer">`): wordmark, search
 * affordance, "Library" nav with registry counts, a page-contextual section,
 * app destinations, and a theme footer.
 *
 * The contextual section follows the page: categories on the components
 * gallery (they drive its chip filter), every component by category on a
 * component's page, and every block on a block's page. On a page of its own a
 * component or block is one of a set, and the list is how the next one is
 * picked without going back to the grid.
 */

interface DrawerNavContentProps {
  /**
   * Called after any nav item is pressed. The overlay shell uses it to close
   * the drawer; the rail passes nothing (it's persistent).
   */
  onNavigate?: () => void;
  /**
   * Renders the sidebar toggle beside the wordmark. The rail collapses itself;
   * the overlay closes.
   */
  onToggleSidebar?: () => void;
  /** Accessible label for the sidebar toggle. */
  toggleSidebarLabel?: string;
}

interface NavItemProps {
  label: string;
  href: string | { pathname: string; params?: Record<string, string> };
  active: boolean;
  count?: number;
  testID: string;
  onNavigate?: () => void;
  /**
   * For a list of siblings (the components on a component's page): moving to
   * another replaces the page instead of stacking it, so Back returns to the
   * gallery, and the active row is scrolled into the sidebar's view.
   */
  sibling?: boolean;
}

/** One drawer row: muted background and foreground text when active. */
function DrawerNavItem({ label, href, active, count, testID, onNavigate, sibling = false }: NavItemProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const ref = React.useRef<React.ComponentRef<typeof View>>(null);

  // A long sibling list can open with its active row below the sidebar's fold.
  React.useEffect(() => {
    if (!sibling || !active || Platform.OS !== "web") return;
    (ref.current as unknown as { scrollIntoView?: (options: { block: "nearest" }) => void } | null)?.scrollIntoView?.({
      block: "nearest",
    });
  }, [sibling, active]);

  return (
    <Link href={href as never} replace={sibling} asChild>
      <Pressable
        ref={ref}
        accessibilityRole="link"
        accessibilityState={{ selected: active }}
        testID={testID}
        onPress={onNavigate}
        style={linkPressableStyle(styles.item, active ? styles.itemActive : undefined)}
      >
        <SansSerifText size="base" style={[styles.itemLabel, active && styles.itemLabelActive]}>
          {label}
        </SansSerifText>
        {typeof count === "number" && (
          <SansSerifText size="xs" style={styles.itemCount}>{count}</SansSerifText>
        )}
      </Pressable>
    </Link>
  );
}

function SectionTitle({ children }: { children: string }) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  return <SansSerifBoldText semantic="eyebrow" style={styles.sectionTitle}>{children}</SansSerifBoldText>;
}

/** The app's own rows: its tabs, then the pages that are not tabs. */
function AppNav({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  // While the gallery is home, Explore is its row, in the Library section.
  const rows = [...NAV_DESTINATIONS, ...APP_PAGES.filter((page) => !page.unlisted)].filter(
    ({ name }) => !IS_GALLERY_APP || name !== "index",
  );
  return (
    <View style={styles.nav} testID="drawer-app-nav">
      {rows.map(({ name, label }) => {
        const href = destinationHref(name);
        return (
          <DrawerNavItem
            key={name}
            label={label}
            href={href}
            active={href === "/" ? pathname === "/" : pathname.startsWith(href)}
            testID={`drawer-nav-${name}`}
            onNavigate={onNavigate}
          />
        );
      })}
    </View>
  );
}

export function DrawerNavContent({
  onNavigate,
  onToggleSidebar,
  toggleSidebarLabel = "Close sidebar",
}: DrawerNavContentProps) {
  const { theme, toggleTheme, currentTheme, scheme } = useTheme();
  const styles = themedStyles(theme);
  const pathname = usePathname();
  const router = useRouter();
  // Global, not local: this renders inside the (main) LAYOUT, whose local
  // params never include a leaf route's ?category — local params in a layout
  // are scoped to the layout's own segment.
  const params = useGlobalSearchParams<{ category?: string }>();

  const onComponentsGallery = pathname.startsWith("/components");
  // On a component's or a block's own page, the id from the path.
  const componentPageId = /^\/components\/([^/]+)/.exec(pathname)?.[1];
  const blockPageId = /^\/blocks\/([^/]+)/.exec(pathname)?.[1];
  const categoryCounts = countByCategory(COMPONENTS, COMPONENT_CATEGORIES);
  const activeCategory =
    typeof params.category === "string" && params.category.length > 0
      ? params.category
      : ALL_CATEGORIES;

  const openSearch = () => {
    requestExploreSearch();
    if (pathname !== GALLERY_HOME) router.navigate(GALLERY_HOME as never);
    onNavigate?.();
  };

  const themeLabel =
    currentTheme === "system"
      ? `System (${scheme})`
      : scheme === "dark"
        ? "Dark"
        : "Light";

  return (
    <View style={styles.root} testID="drawer-nav-content">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          {/* Links home, like the mockups'. */}
          <Link href={"/(main)/(tabs)" as never} asChild>
            <Pressable
              accessibilityRole="link"
              testID="drawer-wordmark"
              onPress={onNavigate}
              style={linkPressableStyle(styles.wordmark)}
            >
              <Wordmark />
            </Pressable>
          </Link>
          {onToggleSidebar && (
            <Pressable
              onPress={onToggleSidebar}
              accessibilityRole="button"
              accessibilityLabel={toggleSidebarLabel}
              testID="drawer-sidebar-toggle"
              hitSlop={targetSlopFor(SIDEBAR_TOGGLE_SIZE)}
              style={styles.sidebarToggle}
            >
              <Icon name="panel-left" size={18} color={theme.colors.textDim} />
              <WebHitTarget insets={targetSlopFor(SIDEBAR_TOGGLE_SIZE)} />
            </Pressable>
          )}
        </View>

        {/* An app with tabs of its own: they lead, and the gallery follows in
            development only. */}
        {IS_GALLERY_APP ? null : <AppNav pathname={pathname} onNavigate={onNavigate} />}

        {IS_GALLERY_APP || __DEV__ ? (
          <>
            {/* Search affordance. The real search field lives on Explore, so this
                goes there and puts the cursor in it. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Search the library on Explore"
              testID="drawer-search"
              onPress={openSearch}
              style={styles.search}
            >
              <SansSerifText size="base" style={styles.searchText}>Search…</SansSerifText>
            </Pressable>

            <SectionTitle>Library</SectionTitle>
            <View style={styles.nav}>
              <DrawerNavItem
                label="Explore"
                href={GALLERY_HOME}
                active={pathname === GALLERY_HOME}
                testID="drawer-nav-explore"
                onNavigate={onNavigate}
              />
              <DrawerNavItem
                label="Components"
                href={SHOWCASE_ROUTES.components}
                active={onComponentsGallery}
                count={getComponentCount()}
                testID="drawer-nav-components"
                onNavigate={onNavigate}
              />
              <DrawerNavItem
                label="Blocks"
                href={SHOWCASE_ROUTES.blocks}
                active={pathname.startsWith("/blocks")}
                count={getBlockCount()}
                testID="drawer-nav-blocks"
                onNavigate={onNavigate}
              />
              <DrawerNavItem
                label="Templates"
                href={SHOWCASE_ROUTES.templates}
                active={pathname.startsWith("/templates")}
                count={SCREEN_TEMPLATES.length}
                testID="drawer-nav-templates"
                onNavigate={onNavigate}
              />
              <DrawerNavItem
                label="Looks"
                href={SHOWCASE_ROUTES.looks}
                active={pathname.startsWith("/looks")}
                count={DEMO_LOOKS.length}
                testID="drawer-nav-looks"
                onNavigate={onNavigate}
              />
            </View>
          </>
        ) : null}

        {/* Page-contextual section. On a component's or a block's own page:
            its siblings. On the components gallery: the categories, whose
            items navigate via the `category` search param, which the gallery
            mirrors into its chip filter. */}
        {componentPageId &&
          groupComponentsByCategory(COMPONENTS).map((group) => (
            <React.Fragment key={group.category}>
              <SectionTitle>{COMPONENT_CATEGORY_LABELS[group.category]}</SectionTitle>
              <View style={styles.nav} testID={`drawer-components-${group.category}`}>
                {group.entries.map((entry) => (
                  <DrawerNavItem
                    key={entry.id}
                    label={entry.id}
                    href={componentDetailRoute(entry.id)}
                    active={entry.id === componentPageId}
                    testID={`drawer-component-${entry.id}`}
                    onNavigate={onNavigate}
                    sibling
                  />
                ))}
              </View>
            </React.Fragment>
          ))}

        {blockPageId && (
          <>
            <SectionTitle>All blocks</SectionTitle>
            <View style={styles.nav} testID="drawer-block-nav">
              {BLOCKS.map((block) => (
                <DrawerNavItem
                  key={block.id}
                  label={block.label}
                  href={blockDetailRoute(block.id)}
                  active={block.id === blockPageId}
                  testID={`drawer-block-${block.id}`}
                  onNavigate={onNavigate}
                  sibling
                />
              ))}
            </View>
          </>
        )}

        {onComponentsGallery && !componentPageId && (
          <>
            <SectionTitle>Categories</SectionTitle>
            <View style={styles.nav} testID="drawer-category-nav">
              <DrawerNavItem
                label="All"
                href={{ pathname: SHOWCASE_ROUTES.components, params: { category: ALL_CATEGORIES } }}
                active={activeCategory === ALL_CATEGORIES}
                count={getComponentCount()}
                testID="drawer-category-all"
                onNavigate={onNavigate}
              />
              {COMPONENT_CATEGORIES.map((category) => (
                <DrawerNavItem
                  key={category}
                  label={COMPONENT_CATEGORY_LABELS[category]}
                  href={{ pathname: SHOWCASE_ROUTES.components, params: { category } }}
                  active={activeCategory === category}
                  count={categoryCounts[category]}
                  testID={`drawer-category-${category}`}
                  onNavigate={onNavigate}
                />
              ))}
            </View>
          </>
        )}

        {IS_GALLERY_APP ? (
          <>
            <SectionTitle>App</SectionTitle>
            <AppNav pathname={pathname} onNavigate={onNavigate} />
          </>
        ) : null}
      </ScrollView>

      {/* Theme footer — label + toggle, like the mockups' `.d-foot`. */}
      <View style={styles.footer}>
        <SansSerifText size="sm" style={styles.footerLabel}>Theme: {themeLabel}</SansSerifText>
        <Pressable
          onPress={toggleTheme}
          accessibilityRole="button"
          accessibilityLabel="Toggle theme"
          testID="drawer-theme-toggle"
          hitSlop={targetSlopFor(THEME_BUTTON_SIZE)}
          style={styles.footerButton}
        >
          <Icon name={scheme === "dark" ? "moon" : "sun"} size={15} color={theme.colors.textDim} />
          <WebHitTarget insets={targetSlopFor(THEME_BUTTON_SIZE)} />
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  ({
    root: {
      flex: 1,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: spacing.md,
      gap: spacing.xs,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    sidebarToggle: {
      width: SIDEBAR_TOGGLE_SIZE,
      height: SIDEBAR_TOGGLE_SIZE,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: spacing.radiusSm,
    },
    wordmark: {
      flexShrink: 1,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    search: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: spacing.radiusSm,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      marginBottom: spacing.md,
      backgroundColor: theme.colors.background,
    },
    searchText: {
      color: theme.colors.textDim,
    },
    // Margin, not padding: StyledText owns its box spacing, and the outer
    // margins reproduce the previous padding exactly (no background or border
    // sits on this label).
    sectionTitle: {
      color: theme.colors.textDim,
      marginHorizontal: spacing.xs,
      marginTop: spacing.md,
      marginBottom: spacing.xs,
    },
    nav: {
      gap: 2,
    },
    item: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: spacing.base,
      paddingHorizontal: 10,
      borderRadius: spacing.radiusSm,
    },
    itemActive: {
      backgroundColor: theme.colors.muted,
    },
    itemLabel: {
      color: theme.colors.textDim,
    },
    itemLabelActive: {
      color: theme.colors.text,
    },
    itemCount: {
      color: theme.colors.textDim,
    },
    footer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    footerLabel: {
      color: theme.colors.textDim,
    },
    footerButton: {
      width: THEME_BUTTON_SIZE,
      height: THEME_BUTTON_SIZE,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: spacing.radiusSm,
      borderWidth: 1,
      borderColor: theme.colors.borderStrong,
    },
  }) as const;

const themedStyles = createThemedStyles(createStyles);
