import React from "react";
import { Pressable, ScrollView, View, type ViewStyle } from "react-native";
import { Link, usePathname, useGlobalSearchParams } from "expo-router";
import { useTheme, useTreatment, withAlpha } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles, targetSlopFor, WebHitTarget } from "@mrmeg/expo-ui/lib";
import { spacing, type Theme } from "@mrmeg/expo-ui/constants";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";

import { NAV_DESTINATIONS } from "@/client/features/navigation/navDestinations";
import { linkPressableStyle } from "@/client/features/navigation/linkPressableStyle";
import {
  ALL_CATEGORIES,
  COMPONENT_CATEGORIES,
  COMPONENT_CATEGORY_LABELS,
  SHOWCASE_ROUTES,
  countByCategory,
} from "@/client/showcase/filters";
import { DEMO_LOOKS } from "@/client/showcase/looks";
import {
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
 * affordance, "Library" nav with registry counts, a page-contextual category
 * section on the components gallery, app destinations, and a theme footer.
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
}

/** One drawer row: muted background and foreground text when active. */
function DrawerNavItem({ label, href, active, count, testID, onNavigate }: NavItemProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  return (
    <Link href={href as never} asChild>
      <Pressable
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

export function DrawerNavContent({
  onNavigate,
  onToggleSidebar,
  toggleSidebarLabel = "Close sidebar",
}: DrawerNavContentProps) {
  const { theme, toggleTheme, currentTheme, scheme } = useTheme();
  const glassChrome = useTreatment("chrome") === "glass";
  const styles = themedStyles(theme);
  const pathname = usePathname();
  // Global, not local: this renders inside the (main) LAYOUT, whose local
  // params never include a leaf route's ?category — local params in a layout
  // are scoped to the layout's own segment.
  const params = useGlobalSearchParams<{ category?: string }>();

  const onComponentsGallery = pathname.startsWith("/components");
  const categoryCounts = countByCategory(COMPONENTS, COMPONENT_CATEGORIES);
  const activeCategory =
    typeof params.category === "string" && params.category.length > 0
      ? params.category
      : ALL_CATEGORIES;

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
          {/* Wordmark — accent dot + package name, links home like the mockups'. */}
          <Link href={"/(main)/(tabs)" as never} asChild>
            <Pressable
              accessibilityRole="link"
              testID="drawer-wordmark"
              onPress={onNavigate}
              style={linkPressableStyle(styles.wordmark)}
            >
              <View
                style={[
                  styles.wordmarkDot,
                  glassChrome
                    ? ({ boxShadow: `0px 0px 8px ${withAlpha(theme.colors.accent, 0.55)}` } as ViewStyle)
                    : null,
                ]}
              />
              <SansSerifBoldText size="base" style={styles.wordmarkText}>@mrmeg/expo-ui</SansSerifBoldText>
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

        {/* Search affordance. The real search field lives on Explore, so this
            navigates there. */}
        <Link href={"/(main)/(tabs)" as never} asChild>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Search the library on Explore"
            testID="drawer-search"
            onPress={onNavigate}
            style={linkPressableStyle(styles.search)}
          >
            <SansSerifText size="base" style={styles.searchText}>Search…</SansSerifText>
          </Pressable>
        </Link>

        <SectionTitle>Library</SectionTitle>
        <View style={styles.nav}>
          <DrawerNavItem
            label="Overview"
            href="/(main)/(tabs)"
            active={pathname === "/"}
            testID="drawer-nav-overview"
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

        {/* Page-contextual section: component categories, only while the
            components gallery is the active page (mockups/02-components.html).
            Items navigate via the `category` search param, which the gallery
            mirrors into its chip filter. */}
        {onComponentsGallery && (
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

        <SectionTitle>App</SectionTitle>
        <View style={styles.nav}>
          {NAV_DESTINATIONS.filter((destination) => destination.name !== "index").map(
            (destination) => (
              <DrawerNavItem
                key={destination.name}
                label={destination.label}
                href={`/(main)/(tabs)/${destination.name}`}
                active={pathname.startsWith(`/${destination.name}`)}
                testID={`drawer-nav-${destination.name}`}
                onNavigate={onNavigate}
              />
            ),
          )}
        </View>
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
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.xs,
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
