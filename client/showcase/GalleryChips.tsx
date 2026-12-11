/**
 * Horizontal category filter chips, shared by all three galleries.
 *
 * The chip row is the mobile stand-in for the desktop mockups' category rail
 * (mockups/02-components.html sidebar → mockups/05-mobile.html `chip-row`), so
 * it's one component rather than three near-copies. Counts are optional: the
 * templates gallery labels its "All" chip "All 17" per mockup 04, while the
 * blocks gallery uses bare labels per mockup 03.
 *
 * Each chip is drawn at its compact size inside a pressable that is a full
 * 44 pt tall (`spacing.touchTarget`). The extra height is transparent, so the
 * chips look the same; it is real layout rather than `hitSlop` because the
 * scroll view clips touches outside its own bounds on Fabric and the web.
 */

import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

import { blurActiveElementOnWeb } from "@/client/features/navigation/blurActiveElementOnWeb";
import { ALL_CATEGORIES, type CategoryFilter } from "./filters";

export interface GalleryChip<C extends string> {
  /** The filter this chip applies. `"all"` for the leading chip. */
  value: CategoryFilter<C>;
  /** Display label. */
  label: string;
  /** Optional trailing count, rendered dimmer than the label. */
  count?: number;
}

interface GalleryChipsProps<C extends string> {
  chips: GalleryChip<C>[];
  selected: CategoryFilter<C>;
  onSelect: (value: CategoryFilter<C>) => void;
  /** Accessibility label for the group, e.g. "Filter components by category". */
  label: string;
  /**
   * Wrap onto more lines instead of scrolling sideways. For a short set where
   * every option should be in view at once (a playground's prop values), as
   * opposed to a filter row that may run past the screen. The group is then a
   * radio group: one value of a prop, not a view switch.
   */
  wrap?: boolean;
  testID?: string;
}

export function GalleryChips<C extends string>({
  chips,
  selected,
  onSelect,
  label,
  wrap = false,
  testID,
}: GalleryChipsProps<C>) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  const items = chips.map((chip) => {
    const active = chip.value === selected;
    return (
      <Pressable
        key={chip.value}
        onPress={() => onSelect(chip.value)}
        onPressIn={blurActiveElementOnWeb}
        accessibilityRole={wrap ? "radio" : "tab"}
        accessibilityState={wrap ? { checked: active } : { selected: active }}
        testID={testID ? `${testID}-${chip.value}` : undefined}
        style={[
          styles.target,
          Platform.OS === "web" ? { cursor: "pointer" as never } : null,
        ]}
      >
        <View style={[styles.chip, active ? styles.chipActive : styles.chipInactive]}>
          <SansSerifText
            size="base"
            fontWeight={active ? "medium" : "regular"}
            style={active ? styles.chipTextActive : styles.chipTextInactive}
          >
            {chip.label}
          </SansSerifText>
          {chip.count !== undefined && (
            <View style={active ? styles.countActive : styles.countInactive}>
              <SansSerifText
                size="xs"
                style={active ? styles.countTextActive : styles.countTextInactive}
              >
                {chip.count}
              </SansSerifText>
            </View>
          )}
        </View>
      </Pressable>
    );
  });

  if (wrap) {
    return (
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={label} testID={testID}>
        {items}
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
      accessibilityLabel={label}
      testID={testID}
    >
      {items}
    </ScrollView>
  );
}

/**
 * Chip list for a category table: the "All" chip, then one chip per category
 * that has entries. Counts come from `countByCategory`, which keeps zero-count
 * categories so the section badges stay stable — but a chip reading "Social
 * proof 0" only offers to empty the gallery, so it's dropped here. "All" always
 * survives, even when every category is empty.
 */
export function buildCategoryChips<C extends string>(
  categories: readonly C[],
  labels: Record<C, string>,
  counts: Record<C, number>,
  allLabel: string,
  allCount?: number,
): GalleryChip<C>[] {
  return [
    { value: ALL_CATEGORIES, label: allLabel, count: allCount },
    ...categories
      .filter((category) => counts[category] > 0)
      .map((category) => ({
        value: category,
        label: labels[category],
        count: counts[category],
      })),
  ];
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      gap: spacing.sm,
    },
    // Rows of 44 pt targets stack with no gap: the drawn chips are shorter
    // than their targets, which already leaves air between the lines.
    wrap: {
      alignSelf: "stretch",
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: spacing.sm,
    },
    // The touch target: 44 pt tall, the drawn chip centred in it.
    target: {
      minHeight: spacing.touchTarget,
      justifyContent: "center",
    },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
      paddingVertical: spacing.xs + 2,
      paddingHorizontal: spacing.sm + 4,
      borderRadius: spacing.radiusFull,
      borderWidth: 1,
    },
    chipActive: {
      backgroundColor: theme.colors.primary,
      borderColor: theme.colors.primary,
    },
    chipInactive: {
      backgroundColor: theme.colors.card,
      borderColor: theme.colors.border,
    },
    chipTextActive: {
      color: theme.colors.primaryForeground,
    },
    chipTextInactive: {
      color: theme.colors.textDim,
    },
    countActive: {
      paddingHorizontal: spacing.xs + 1,
      borderRadius: spacing.radiusFull,
      backgroundColor: theme.colors.background,
    },
    countInactive: {
      paddingHorizontal: spacing.xs + 1,
      borderRadius: spacing.radiusFull,
      backgroundColor: theme.colors.muted,
    },
    countTextActive: {
      color: theme.colors.foreground,
    },
    countTextInactive: {
      color: theme.colors.mutedForeground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
