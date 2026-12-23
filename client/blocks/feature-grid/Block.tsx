import React from "react";
import { Platform, View, StyleSheet, StyleProp, ViewStyle, type DimensionValue } from "react-native";
import { useDimensions, useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { Icon, type IconName } from "@mrmeg/expo-ui/components/Icon";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FeatureGridItem {
  title: string;
  description: string;
  /**
   * A glyph beside the title. Leave it out unless it carries meaning the
   * title doesn't (a platform, a file type); a lightning bolt for "fast" is
   * decoration.
   */
  icon?: IconName;
}

export interface FeatureGridBlockProps {
  /** Features, rendered in order. */
  items?: FeatureGridItem[];
  /** Container style override. */
  style?: StyleProp<ViewStyle>;
}

// A feature sits under the page's title and a section's. Without a level, web
// renders a header as another `<h1>`.
const HEADING_LEVEL = Platform.OS === "web" ? { "aria-level": 3 } : null;

const DEFAULT_ITEMS: FeatureGridItem[] = [
  {
    title: "Themed by default",
    description: "Every block reads the active theme. Swap palettes without touching a block.",
  },
  {
    title: "Native and web",
    description: "One source renders to iOS, Android, and the web.",
  },
  {
    title: "Recipe included",
    description: "Each block lists the components it composes, so you can see how it is built.",
  },
  {
    title: "Copy, don't import",
    description: "Blocks are open code. Copy the folder and make it yours.",
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * FeatureGridBlock
 *
 * Title + copy pairs, read like a list: one column on phones, two from
 * mid-width up. Each feature sits flat on the container's gutter, separated by
 * whitespace rather than boxed in a card, and leads with its title; an icon is
 * optional and sits beside the title, never above it as a tile. Column count
 * comes from `useDimensions()` (seeded for the export-time prerender) rather
 * than `useWindowDimensions()`, and the per-item width is an inline
 * `flexBasis` so the value always ships in the exported HTML shell, which the
 * client's first render must match.
 *
 * @example
 * ```tsx
 * <FeatureGridBlock
 *   items={[{ title: "Works offline", description: "Edits sync when you reconnect." }]}
 * />
 * ```
 */
export function FeatureGridBlock({ items = DEFAULT_ITEMS, style: styleOverride }: FeatureGridBlockProps) {
  const { theme } = useTheme();
  const { isSmallScreen } = useDimensions();
  const styles = themedStyles(theme);

  const columns = isSmallScreen ? 1 : 2;
  // Percentage basis rather than a measured pixel width: no onLayout pass, and
  // the subtraction keeps two items plus their column gap inside one row;
  // flexGrow takes up the slack.
  const itemBasis: DimensionValue = `${100 / columns - (columns > 1 ? 4 : 0)}%`;

  return (
    <View style={[styles.container, styleOverride]}>
      <View style={styles.grid}>
        {items.map((item) => (
          <View key={item.title} style={[styles.item, { flexBasis: itemBasis }]}>
            <View style={styles.titleRow}>
              {item.icon && (
                <Icon name={item.icon} size={spacing.iconSm} color={theme.colors.foreground} decorative />
              )}
              <SansSerifBoldText size="base" style={styles.title} accessibilityRole="header" {...HEADING_LEVEL}>
                {item.title}
              </SansSerifBoldText>
            </View>
            <SansSerifText size="sm" style={styles.description}>
              {item.description}
            </SansSerifText>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

// Module scope, not render time: theme-dependent styles created during render
// miss the stylesheet snapshot baked into the exported HTML, so the shell
// paints unstyled until the client re-inserts the rules.
const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      backgroundColor: theme.colors.background,
      paddingHorizontal: spacing.screenPadding,
      paddingVertical: spacing.xl,
    },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      rowGap: spacing.lg,
      columnGap: spacing.lg,
    },
    item: {
      flexGrow: 1,
      gap: spacing.xs,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
    },
    title: {
      flexShrink: 1,
    },
    description: {
      color: theme.colors.mutedForeground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
