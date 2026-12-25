import React, { useMemo, ReactNode, useState, useCallback } from "react";
import {
  View,
  RefreshControl,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from "react-native";
import { useTheme, useWindowInsets } from "@mrmeg/expo-ui/hooks";
import { useScreenChrome, useScreenScrollHandler } from "@mrmeg/expo-ui/state";
import { NativeHeaderFlatList } from "@/client/lib/navigation/nativeHeaderScroll";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText, StyledText } from "@mrmeg/expo-ui/components/StyledText";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Hydrated } from "@mrmeg/expo-ui/components/Hydrated";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@mrmeg/expo-ui/components/Select";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { ToggleGroup, ToggleGroupIcon, ToggleGroupItem } from "@mrmeg/expo-ui/components/ToggleGroup";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Icon, type IconName } from "@mrmeg/expo-ui/components/Icon";
import { Skeleton } from "@mrmeg/expo-ui/components/Skeleton";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SearchFilter {
  key: string;
  label: string;
  active: boolean;
}

export interface SearchSortOption {
  key: string;
  label: string;
}

export interface SearchResultsEmptyAction {
  label: string;
  onPress: () => void;
}

export interface SearchResultsScreenProps<T> {
  data: T[];
  renderItem: (item: T, index: number) => ReactNode;
  renderGridItem?: (item: T, index: number) => ReactNode;
  keyExtractor: (item: T, index: number) => string;
  searchPlaceholder?: string;
  onSearch?: (query: string) => void;
  initialQuery?: string;
  filters?: SearchFilter[];
  /**
   * Whether one filter is active at a time (radio chips) or any number
   * (toggle chips). @default "single"
   */
  filterSelection?: "single" | "multiple";
  /** Called with the filter whose chip was pressed. */
  onFilterPress?: (filter: SearchFilter) => void;
  sortOptions?: SearchSortOption[];
  selectedSort?: string;
  onSortChange?: (sortKey: string) => void;
  viewMode?: "list" | "grid";
  onViewModeChange?: (mode: "list" | "grid") => void;
  gridColumns?: number;
  resultCount?: number;
  /** Noun after the count. @default "results" */
  resultLabel?: string;
  /** Noun after a count of one. @default "result" */
  resultLabelSingular?: string;
  loading?: boolean;
  skeletonCount?: number;
  emptyIcon?: IconName;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: SearchResultsEmptyAction;
  emptySuggestions?: string[];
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

export function SearchResultsScreen<T>({
  data,
  renderItem,
  renderGridItem,
  keyExtractor,
  searchPlaceholder = "Search",
  onSearch,
  initialQuery = "",
  filters,
  filterSelection = "single",
  onFilterPress,
  sortOptions,
  selectedSort,
  onSortChange,
  viewMode = "list",
  onViewModeChange,
  gridColumns = 2,
  resultCount,
  resultLabel = "results",
  resultLabelSingular = "result",
  loading = false,
  skeletonCount = 6,
  emptyIcon = "search",
  emptyTitle = "No results found",
  emptyDescription,
  emptyAction,
  emptySuggestions,
  onRefresh,
  refreshing = false,
  header,
  style: styleOverride,
  edges = ["bottom"],
  testID = "search-screen",
}: SearchResultsScreenProps<T>) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  // The list owns the scroll, so the bottom inset goes on its content (the
  // last row scrolls up out from under the home indicator); Screen takes the
  // other edges and paints the background.
  const insets = useWindowInsets();
  const { headerInset } = useScreenChrome();
  const handleScroll = useScreenScrollHandler();
  const topHeaderInset = !edges.includes("top") && headerInset > 0 ? headerInset : 0;
  const bottomInset = edges.includes("bottom") ? insets.bottom : 0;
  const listEdges = edges.filter((edge) => edge !== "bottom");
  const [searchQuery, setSearchQuery] = useState(initialQuery);

  const handleSearch = useCallback(
    (query: string) => {
      setSearchQuery(query);
      onSearch?.(query);
    },
    [onSearch]
  );

  const currentSort = sortOptions?.find((o) => o.key === selectedSort) ?? sortOptions?.[0];

  const displayCount = resultCount ?? data.length;
  const isGrid = viewMode === "grid";

  // Header (search bar + filters + toolbar) is extracted into a memoized child
  // so this screen stays focused on list orchestration. `editable` is false
  // only while the skeleton shows.
  const renderHeaderContent = useCallback(
    (editable: boolean) => (
      <SearchResultsHeader
        styles={styles}
        theme={theme}
        editable={editable}
        searchPlaceholder={searchPlaceholder}
        searchQuery={searchQuery}
        onChangeSearch={handleSearch}
        filters={filters}
        filterSelection={filterSelection}
        onFilterPress={onFilterPress}
        sortOptions={sortOptions}
        onSortChange={onSortChange}
        currentSort={currentSort}
        displayCount={displayCount}
        resultLabel={displayCount === 1 ? resultLabelSingular : resultLabel}
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
      />
    ),
    [
      styles,
      theme,
      searchPlaceholder,
      searchQuery,
      handleSearch,
      filters,
      filterSelection,
      onFilterPress,
      sortOptions,
      onSortChange,
      currentSort,
      displayCount,
      resultLabel,
      resultLabelSingular,
      viewMode,
      onViewModeChange,
    ]
  );

  // ---------------------------------------------------------------------------
  // Stable list plumbing (before any early return — Rules of Hooks)
  // ---------------------------------------------------------------------------

  const renderRow = useCallback(
    ({ item, index }: { item: T; index: number }) => {
      const renderForMode = isGrid && renderGridItem ? renderGridItem : renderItem;
      return (
        <View style={isGrid ? styles.gridItemWrapper : undefined}>
          {renderForMode(item, index)}
        </View>
      );
    },
    [isGrid, renderGridItem, renderItem, styles]
  );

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

  // ---------------------------------------------------------------------------
  // Loading state
  // ---------------------------------------------------------------------------

  if (loading) {
    return (
      <Screen edges={edges} padded={false} style={styleOverride} testID={testID}>
        <View style={styles.column}>
          {header}
          {renderHeaderContent(false)}
          <View style={styles.skeletonList}>
            {isGrid ? (
              <View style={styles.skeletonGrid}>
                {Array.from({ length: skeletonCount }).map((_, i) => (
                  <View key={i} style={[styles.skeletonGridItem, { width: `${100 / gridColumns - 2}%` as `${number}%` }]}>
                    <Skeleton width="100%" height={120} borderRadius={spacing.radiusLg} />
                    <View style={styles.skeletonText}>
                      <Skeleton width="80%" height={14} />
                      <Skeleton width="50%" height={12} />
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              Array.from({ length: skeletonCount }).map((_, i) => (
                <View key={i} style={styles.skeletonItem}>
                  <Skeleton width={40} height={40} borderRadius={spacing.radiusMd} />
                  <View style={styles.skeletonText}>
                    <Skeleton width="70%" height={16} />
                    <Skeleton width="40%" height={12} />
                  </View>
                </View>
              ))
            )}
          </View>
        </View>
      </Screen>
    );
  }

  // ---------------------------------------------------------------------------
  // Empty state
  // ---------------------------------------------------------------------------

  const renderEmpty = () => (
    <EmptyState
      style={styles.emptyContainer}
      icon={emptyIcon}
      iconSize={48}
      title={emptyTitle}
      description={emptyDescription}
      actionLabel={emptyAction?.label}
      onAction={emptyAction?.onPress}
    >
      {emptySuggestions && emptySuggestions.length > 0 && (
        <View style={styles.suggestionsContainer}>
          <SansSerifText size="sm" style={styles.suggestionsLabel}>Try searching for</SansSerifText>
          <View style={styles.suggestionsRow}>
            {emptySuggestions.map((suggestion) => (
              <Button
                key={suggestion}
                preset="secondary"
                size="md"
                minTouchTarget
                onPress={() => handleSearch(suggestion)}
                text={suggestion}
                accessibilityHint="Searches for this term"
              />
            ))}
          </View>
        </View>
      )}
    </EmptyState>
  );

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  // An element, not a component. A component defined here closes over the
  // query, so it would be a new type on every keystroke: the list would remount
  // its header and the search field would lose focus after each character.
  const listHeader = (
    <>
      {header}
      {renderHeaderContent(true)}
    </>
  );

  return (
    <Screen edges={listEdges} padded={false} headerInset="none" style={styleOverride} testID={testID}>
      <NativeHeaderFlatList
        testID="search-list"
        key={viewMode}
        data={data}
        keyExtractor={keyExtractor}
        numColumns={isGrid ? gridColumns : 1}
        renderItem={renderRow}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={[
          styles.column,
          data.length === 0 && styles.emptyFlatList,
          topHeaderInset > 0 ? { paddingTop: topHeaderInset } : null,
          { paddingBottom: (data.length === 0 ? 0 : spacing.xxl) + bottomInset },
        ]}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        columnWrapperStyle={isGrid && data.length > 0 ? styles.gridRow : undefined}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      />
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Header (search bar + filter chips + toolbar)
// ---------------------------------------------------------------------------

interface SearchResultsHeaderProps {
  styles: ReturnType<typeof createStyles>;
  theme: Theme;
  editable: boolean;
  searchPlaceholder: string;
  searchQuery: string;
  onChangeSearch: (query: string) => void;
  filters?: SearchFilter[];
  filterSelection: "single" | "multiple";
  onFilterPress?: (filter: SearchFilter) => void;
  sortOptions?: SearchSortOption[];
  onSortChange?: (sortKey: string) => void;
  currentSort?: SearchSortOption;
  displayCount: number;
  resultLabel: string;
  viewMode: "list" | "grid";
  onViewModeChange?: (mode: "list" | "grid") => void;
}

const SearchResultsHeader = React.memo(function SearchResultsHeader({
  styles,
  theme,
  editable,
  searchPlaceholder,
  searchQuery,
  onChangeSearch,
  filters,
  filterSelection,
  onFilterPress,
  sortOptions,
  onSortChange,
  currentSort,
  displayCount,
  resultLabel,
  viewMode,
  onViewModeChange,
}: SearchResultsHeaderProps) {
  const hasSort = !!sortOptions && sortOptions.length > 0 && !!onSortChange;
  const showToolbar = hasSort || !!onViewModeChange || displayCount > 0;

  // The chips are the kit's toggle group: radio semantics for one active
  // filter, toggle buttons for several, and the selected state announced.
  const activeKeys = (filters ?? []).filter((f) => f.active).map((f) => f.key);
  const pressFilter = (key: string | undefined) => {
    const filter = filters?.find((f) => f.key === key);
    if (filter) onFilterPress?.(filter);
  };
  const filterChips = filters?.map((filter) => (
    <ToggleGroupItem key={filter.key} value={filter.key} disabled={!editable}>
      <StyledText>{filter.label}</StyledText>
    </ToggleGroupItem>
  ));

  return (
    <>
      <View style={styles.searchContainer}>
        <TextInput
          placeholder={searchPlaceholder}
          value={editable ? searchQuery : ""}
          onChangeText={editable ? onChangeSearch : undefined}
          editable={editable}
          accessibilityLabel={searchPlaceholder}
          leftElement={<Icon name="search" size={18} color={theme.colors.mutedForeground} />}
        />
      </View>

      {filters && filters.length > 0 && (
        <View style={styles.filtersContainer}>
          {filterSelection === "multiple" ? (
            <ToggleGroup
              type="multiple"
              variant="chip"
              size="lg"
              value={activeKeys}
              onValueChange={(next) => {
                // Exactly one key differs from the current set: the pressed chip.
                const added = next.find((key) => !activeKeys.includes(key));
                const removed = activeKeys.find((key) => !next.includes(key));
                pressFilter(added ?? removed);
              }}
              accessibilityLabel="Filters"
            >
              {filterChips}
            </ToggleGroup>
          ) : (
            <ToggleGroup
              type="single"
              variant="chip"
              size="lg"
              value={activeKeys[0]}
              onValueChange={(next) => {
                // Pressing the active chip again keeps it; a single filter is never empty.
                if (next) pressFilter(next);
              }}
              accessibilityLabel="Filters"
            >
              {filterChips}
            </ToggleGroup>
          )}
        </View>
      )}

      {showToolbar && (
        <View style={styles.toolbar}>
          <SansSerifText size="sm" style={styles.resultCountText} accessibilityLiveRegion="polite">
            {displayCount} {resultLabel}
          </SansSerifText>

          <View style={styles.toolbarRight}>
            {hasSort && (
              // A real menu: every order is visible before choosing one. Radix
              // ids differ between the server and the client, so the menu
              // mounts after hydration; the fallback holds its place.
              <Hydrated
                fallback={
                  <SansSerifText size="sm" style={styles.sortFallback}>
                    {currentSort?.label}
                  </SansSerifText>
                }
              >
                <Select
                  value={currentSort ? { value: currentSort.key, label: currentSort.label } : undefined}
                  onValueChange={(option) => {
                    if (option) onSortChange?.(option.value);
                  }}
                >
                  <SelectTrigger
                    size="md"
                    hitSlop={4}
                    disabled={!editable}
                    accessibilityLabel={`Sort by ${currentSort?.label ?? ""}`.trim()}
                  >
                    <SelectValue placeholder={currentSort?.label ?? "Sort"} />
                  </SelectTrigger>
                  <SelectContent>
                    {sortOptions.map((option) => (
                      <SelectItem key={option.key} value={option.key} label={option.label} />
                    ))}
                  </SelectContent>
                </Select>
              </Hydrated>
            )}

            {onViewModeChange && (
              <ToggleGroup
                type="single"
                value={viewMode}
                onValueChange={(next) => {
                  if (next === "list" || next === "grid") onViewModeChange(next);
                }}
                accessibilityLabel="Layout"
              >
                <ToggleGroupItem value="list" accessibilityLabel="List" disabled={!editable}>
                  <ToggleGroupIcon name="list" />
                </ToggleGroupItem>
                <ToggleGroupItem value="grid" accessibilityLabel="Grid" disabled={!editable}>
                  <ToggleGroupIcon name="layout-grid" />
                </ToggleGroupItem>
              </ToggleGroup>
            )}
          </View>
        </View>
      )}
    </>
  );
});

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Wide screens cap and centre the column instead of boxing it.
    column: {
      width: "100%",
      maxWidth: 640,
      alignSelf: "center",
    },

    // Search
    searchContainer: {
      paddingHorizontal: spacing.screenPadding,
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
    },

    // Filters
    filtersContainer: {
      paddingHorizontal: spacing.screenPadding,
      paddingTop: spacing.xs,
    },

    // Toolbar. Tall enough that the controls' 44 pt hit areas stay inside it
    // (a touch outside a parent's bounds never reaches the child on native).
    // Wraps: at a large text size the sort menu and the layout toggle move
    // under the count instead of running off the right edge.
    toolbar: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.sm,
      minHeight: spacing.touchTarget + spacing.sm,
      paddingHorizontal: spacing.screenPadding,
      paddingVertical: spacing.xs,
    },
    resultCountText: {
      flexShrink: 1,
      color: theme.colors.mutedForeground,
    },
    toolbarRight: {
      flexDirection: "row",
      flexWrap: "wrap",
      flexShrink: 1,
      alignItems: "center",
      gap: spacing.sm,
    },
    sortFallback: {
      color: theme.colors.mutedForeground,
    },

    // List
    emptyFlatList: {
      flexGrow: 1,
    },

    // Grid
    gridRow: {
      paddingHorizontal: spacing.screenPadding,
      gap: spacing.sm,
    },
    gridItemWrapper: {
      flex: 1,
    },

    // Empty state
    emptyContainer: {
      flex: 1,
    },
    suggestionsContainer: {
      marginTop: spacing.lg,
      alignItems: "center",
      gap: spacing.sm,
    },
    suggestionsLabel: {
      color: theme.colors.mutedForeground,
    },
    suggestionsRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: spacing.xs,
    },

    // Skeletons
    skeletonList: {
      paddingHorizontal: spacing.screenPadding,
      gap: spacing.md,
    },
    skeletonItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      paddingVertical: spacing.sm,
    },
    skeletonText: {
      flex: 1,
      gap: spacing.xs,
    },
    skeletonGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
    },
    skeletonGridItem: {
      gap: spacing.sm,
    },
  });

const themedStyles = createThemedStyles(createStyles);
