import React, { useMemo, ReactNode, useCallback } from "react";
import {
  View,
  Pressable,
  RefreshControl,
  StyleSheet,
  StyleProp,
  ViewStyle,
  useWindowDimensions,
} from "react-native";
import { useTheme, useWindowInsets } from "@mrmeg/expo-ui/hooks";
import { useScreenChrome, useScreenScrollHandler } from "@mrmeg/expo-ui/state";
import { NativeHeaderFlatList } from "@/client/lib/navigation/nativeHeaderScroll";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText, StyledText } from "@mrmeg/expo-ui/components/StyledText";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Hydrated } from "@mrmeg/expo-ui/components/Hydrated";
import type { IconName } from "@mrmeg/expo-ui/components/Icon";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@mrmeg/expo-ui/components/Select";
import { SkeletonCard } from "@mrmeg/expo-ui/components/Skeleton";
import { ToggleGroup, ToggleGroupItem } from "@mrmeg/expo-ui/components/ToggleGroup";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CardGridCategory {
  key: string;
  label: string;
}

export interface SortOption {
  key: string;
  label: string;
}

export interface CardGridEmptyAction {
  label: string;
  onPress: () => void;
}

export interface CardGridScreenProps<T> {
  data: T[];
  renderCard: (item: T, index: number) => ReactNode;
  keyExtractor: (item: T, index: number) => string;
  categories?: CardGridCategory[];
  selectedCategory?: string;
  onCategoryChange?: (key: string) => void;
  sortOptions?: SortOption[];
  selectedSort?: string;
  onSortChange?: (key: string) => void;
  /** Columns at the standard text sizes; an accessibility text size shows one. @default 2 */
  columns?: number;
  cardSpacing?: number;
  onCardPress?: (item: T) => void;
  /** What a screen reader announces for a pressable card; defaults to the card's text. */
  cardAccessibilityLabel?: (item: T) => string;
  loading?: boolean;
  skeletonCount?: number;
  /** Only when it tells this state from another. None by default. */
  emptyIcon?: IconName;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: CardGridEmptyAction;
  onRefresh?: () => void;
  refreshing?: boolean;
  header?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Safe-area edges this screen owns (see `Screen`); default bottom only (under a Stack header). */
  edges?: ScreenEdges;
  testID?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/** iOS's largest standard text size; every accessibility size is past it. */
const LARGE_TEXT_SCALE = 1.35;

export function CardGridScreen<T>({
  data,
  renderCard,
  keyExtractor,
  categories,
  selectedCategory,
  onCategoryChange,
  sortOptions,
  selectedSort,
  onSortChange,
  columns: standardColumns = 2,
  cardSpacing = spacing.md,
  onCardPress,
  cardAccessibilityLabel,
  loading = false,
  skeletonCount = 6,
  emptyIcon,
  emptyTitle = "No items",
  emptyDescription,
  emptyAction,
  onRefresh,
  refreshing = false,
  header,
  style: styleOverride,
  edges = ["bottom"],
  testID = "card-grid-screen",
}: CardGridScreenProps<T>) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  // Past iOS's largest standard text size (1.35) a card's title and price no
  // longer fit half the width, so the grid becomes one column.
  const { fontScale } = useWindowDimensions();
  const columns = fontScale > LARGE_TEXT_SCALE ? 1 : standardColumns;

  // The list owns the scroll, so the bottom inset goes on its content (the
  // last row scrolls up out from under the home indicator); Screen takes the
  // other edges and paints the background.
  const insets = useWindowInsets();
  const { headerInset } = useScreenChrome();
  const handleScroll = useScreenScrollHandler();
  const topHeaderInset = !edges.includes("top") && headerInset > 0 ? headerInset : 0;
  const bottomInset = edges.includes("bottom") ? insets.bottom : 0;
  const listEdges = edges.filter((edge) => edge !== "bottom");

  // Hoist per-column flex objects so renderItem hands stable style references to
  // each row instead of allocating fresh ones every render.
  const columnFlexStyle = useMemo<ViewStyle>(() => ({ flex: 1 / columns }), [columns]);
  const fullFlexStyle = useMemo<ViewStyle>(() => ({ flex: 1 }), []);

  const selectedSortOption =
    sortOptions?.find((o) => o.key === selectedSort) ?? sortOptions?.[0];

  // -------------------------------------------------------------------------
  // Category chips: the kit's toggle group, so each chip is a radio with its
  // selected state announced and a full-height target.
  // -------------------------------------------------------------------------

  const renderCategoryTabs = useCallback(() => {
    if (!categories || categories.length === 0) return null;

    return (
      <View style={styles.categoryContainer}>
        <ToggleGroup
          type="single"
          variant="chip"
          size="lg"
          value={selectedCategory}
          onValueChange={(next) => {
            if (next) onCategoryChange?.(next);
          }}
          accessibilityLabel="Categories"
        >
          {categories.map((cat) => (
            <ToggleGroupItem key={cat.key} value={cat.key}>
              <StyledText>{cat.label}</StyledText>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </View>
    );
  }, [categories, selectedCategory, onCategoryChange, styles]);

  // -------------------------------------------------------------------------
  // Sort: a real menu behind the chevron. Radix ids differ between the server
  // and the client, so the menu mounts after hydration; the fallback holds its
  // place in the server HTML.
  // -------------------------------------------------------------------------

  const renderSortRow = useCallback(() => {
    if (!sortOptions || sortOptions.length === 0 || !onSortChange) return null;

    return (
      <View style={styles.sortRow}>
        <Hydrated
          fallback={
            <SansSerifText size="sm" style={styles.sortLabel}>{selectedSortOption?.label}</SansSerifText>
          }
        >
          <Select
            value={selectedSortOption ? { value: selectedSortOption.key, label: selectedSortOption.label } : undefined}
            onValueChange={(option) => {
              if (option) onSortChange(option.value);
            }}
          >
            <SelectTrigger
              size="md"
              hitSlop={4}
              accessibilityLabel="Sort by"
            >
              <SelectValue placeholder={selectedSortOption?.label ?? "Sort"} />
            </SelectTrigger>
            <SelectContent>
              {sortOptions.map((option) => (
                <SelectItem key={option.key} value={option.key} label={option.label} />
              ))}
            </SelectContent>
          </Select>
        </Hydrated>
      </View>
    );
  }, [sortOptions, onSortChange, selectedSortOption, styles]);

  // -------------------------------------------------------------------------
  // List plumbing — stable renderItem / header so FlatList can window.
  // Declared before any early return to satisfy the Rules of Hooks.
  // -------------------------------------------------------------------------

  const renderItem = useCallback(
    ({ item, index }: { item: T; index: number }) => {
      if (onCardPress) {
        return (
          <Pressable
            onPress={() => onCardPress(item)}
            style={columnFlexStyle}
            accessibilityRole="button"
            accessibilityLabel={cardAccessibilityLabel?.(item)}
          >
            <View style={fullFlexStyle}>{renderCard(item, index)}</View>
          </Pressable>
        );
      }

      return <View style={columnFlexStyle}>{renderCard(item, index)}</View>;
    },
    [onCardPress, cardAccessibilityLabel, renderCard, columnFlexStyle, fullFlexStyle]
  );

  const columnWrapperStyle = useMemo<ViewStyle | undefined>(
    () => (columns > 1 ? { gap: cardSpacing } : undefined),
    [columns, cardSpacing]
  );

  const cardGapStyle = useMemo<ViewStyle>(() => ({ gap: cardSpacing }), [cardSpacing]);

  // Pass a component (not an element) so FlatList builds the header JSX lazily —
  // never during an early-return render. renderCategoryTabs / renderSortRow are
  // memoized, so this callback identity is stable across unrelated renders.
  //
  const refreshControl = useMemo(
    () =>
      onRefresh ? (
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.colors.primary}
        />
      ) : undefined,
    [onRefresh, refreshing, theme.colors.primary]
  );

  // -------------------------------------------------------------------------
  // Loading state
  // -------------------------------------------------------------------------

  if (loading) {
    return (
      <Screen edges={edges} padded={false} style={styleOverride} testID={testID}>
        {header}
        {renderCategoryTabs()}
        {renderSortRow()}
        <View style={[styles.skeletonGrid, cardGapStyle]}>
          {Array.from({ length: skeletonCount }).map((_, i) => (
            <View key={i} style={{ flex: 1 / columns }}>
              <SkeletonCard showAvatar={false} imageHeight={120} textLines={2} />
            </View>
          ))}
        </View>
      </Screen>
    );
  }

  // -------------------------------------------------------------------------
  // Empty state
  // -------------------------------------------------------------------------

  const renderEmpty = () => (
    <EmptyState
      style={styles.emptyContainer}
      align="leading"
      icon={emptyIcon}
      title={emptyTitle}
      description={emptyDescription}
      actionLabel={emptyAction?.label}
      onAction={emptyAction?.onPress}
    />
  );

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  // The tabs and sort row pad the 16pt gutter themselves (the chip rail
  // scrolls edge to edge), so inside the list they bleed out of the grid's
  // padding instead of insetting a second time. An element, not a component: a
  // component defined here would be a new type whenever the category or sort
  // changed, and the list would remount the header and reset the chip rail's
  // scroll.
  const listHeader = (
    <>
      {header}
      <View style={styles.headerBleed}>
        {renderCategoryTabs()}
        {renderSortRow()}
      </View>
    </>
  );

  return (
    <Screen edges={listEdges} padded={false} headerInset="none" style={styleOverride} testID={testID}>
      <NativeHeaderFlatList
        // FlatList cannot change `numColumns` once mounted; a new key remounts it.
        key={`columns-${columns}`}
        testID="card-grid-list"
        data={data}
        keyExtractor={keyExtractor}
        numColumns={columns}
        columnWrapperStyle={columnWrapperStyle}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={[
          data.length === 0 ? styles.emptyFlatList : [styles.gridContent, cardGapStyle],
          topHeaderInset > 0 ? { paddingTop: topHeaderInset } : null,
          { paddingBottom: (data.length === 0 ? 0 : spacing.xxl) + bottomInset },
        ]}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      />
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const MAX_CONTENT_WIDTH = 960;

const createStyles = (theme: Theme) =>
  StyleSheet.create({

    // Category chips
    categoryContainer: {
      paddingHorizontal: spacing.screenPadding,
      paddingVertical: spacing.sm,
    },

    // Sort row. Tall enough that the trigger's hit area stays inside it.
    sortRow: {
      flexDirection: "row",
      justifyContent: "flex-end",
      alignItems: "center",
      minHeight: spacing.touchTarget,
      paddingHorizontal: spacing.screenPadding,
      paddingBottom: spacing.sm,
    },
    sortLabel: {
      color: theme.colors.mutedForeground,
    },

    // Grid. Wide screens cap and centre the column instead of boxing it.
    gridContent: {
      width: "100%",
      maxWidth: MAX_CONTENT_WIDTH,
      alignSelf: "center",
      paddingHorizontal: spacing.screenPadding,
      paddingBottom: spacing.xxl,
    },
    headerBleed: {
      marginHorizontal: -spacing.screenPadding,
    },

    // Skeleton loading
    skeletonGrid: {
      width: "100%",
      maxWidth: MAX_CONTENT_WIDTH,
      alignSelf: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      paddingHorizontal: spacing.screenPadding,
    },

    // Empty state
    emptyFlatList: {
      flexGrow: 1,
    },
    emptyContainer: {
      flex: 1,
    },
  });

const themedStyles = createThemedStyles(createStyles);
