import React from "react";
import { View, StyleSheet, StyleProp, ViewStyle, type DimensionValue } from "react-native";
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
  icon: IconName;
  title: string;
  description: string;
}

export interface FeatureGridBlockProps {
  /** Features, rendered in order. */
  items?: FeatureGridItem[];
  /** Container style override. */
  style?: StyleProp<ViewStyle>;
}

const DEFAULT_ITEMS: FeatureGridItem[] = [
  {
    icon: "droplet",
    title: "Themed by default",
    description: "Every block reads the active theme. Swap palettes without touching a block.",
  },
  {
    icon: "smartphone",
    title: "Native + web",
    description: "One source renders to iOS, Android, and the web.",
  },
  {
    icon: "list",
    title: "Recipe included",
    description: "Each block documents the components it composes, so it teaches as it ships.",
  },
  {
    icon: "copy",
    title: "Copy, don't import",
    description: "Blocks are open code. Copy the folder and make it yours.",
  },
  {
    icon: "layout-grid",
    title: "Registry-driven",
    description: "gen:blocks scans meta files and writes the registry; no hand-editing.",
  },
  {
    icon: "search",
    title: "Searchable",
    description: "Blocks surface in the same index as components and templates.",
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * FeatureGridBlock
 *
 * Icon + title + copy features in a responsive grid: one column on phones, two
 * on mid-width, three on wide viewports. Each feature sits flat on the
 * container's gutter, separated by whitespace rather than boxed in a card.
 * Column count comes from `useDimensions()` (seeded for the export-time
 * prerender) rather than `useWindowDimensions()`, and the per-item width is an
 * inline `flexBasis` so the value always ships in the exported HTML shell,
 * which the client's first render must match.
 *
 * @example
 * ```tsx
 * <FeatureGridBlock
 *   items={[{ icon: "droplet", title: "Themed", description: "Reads the active theme." }]}
 * />
 * ```
 */
export function FeatureGridBlock({ items = DEFAULT_ITEMS, style: styleOverride }: FeatureGridBlockProps) {
  const { theme } = useTheme();
  const { isSmallScreen, isMediumScreen } = useDimensions();
  const styles = themedStyles(theme);

  const columns = isSmallScreen ? 1 : isMediumScreen ? 2 : 3;
  // Percentage basis rather than a measured pixel width: no onLayout pass, and
  // the subtraction keeps `columns` items plus their `spacing.lg` column gaps
  // inside one row down to a ~400pt-wide host; flexGrow takes up the slack.
  const itemBasis: DimensionValue = `${100 / columns - (columns > 1 ? 4 : 0)}%`;

  return (
    <View style={[styles.container, styleOverride]}>
      <View style={styles.grid}>
        {items.map((item) => (
          <View key={item.title} style={[styles.item, { flexBasis: itemBasis }]}>
            <View style={styles.iconWrap}>
              <Icon name={item.icon} size={spacing.iconSm} color={theme.colors.accent} decorative />
            </View>
            <SansSerifBoldText size="base">{item.title}</SansSerifBoldText>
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

const ICON_WRAP_SIZE = 32;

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
    iconWrap: {
      width: ICON_WRAP_SIZE,
      height: ICON_WRAP_SIZE,
      borderRadius: spacing.radiusSm,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.muted,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.accent,
      marginBottom: spacing.xs,
    },
    description: {
      color: theme.colors.mutedForeground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
