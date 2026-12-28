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
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { spacing } from "@mrmeg/expo-ui/constants";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Icon, type IconName } from "@mrmeg/expo-ui/components/Icon";
import { Skeleton } from "@mrmeg/expo-ui/components/Skeleton";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ListScreenEmptyAction {
  label: string;
  onPress: () => void;
}

export interface ListScreenProps<T> {
  data: T[];
  renderItem: (item: T, index: number) => ReactNode;
  keyExtractor: (item: T, index: number) => string;
  searchable?: boolean;
  searchPlaceholder?: string;
  onSearch?: (query: string) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Only when it tells this state from another. None by default. */
  emptyIcon?: IconName;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ListScreenEmptyAction;
  loading?: boolean;
  skeletonCount?: number;
  header?: ReactNode;
  /** Safe-area edges this screen owns (see `Screen`); default bottom only (under a Stack header). */
  edges?: ScreenEdges;
  style?: StyleProp<ViewStyle>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ListScreen<T>({
  data,
  renderItem,
  keyExtractor,
  searchable = false,
  searchPlaceholder = "Search",
  onSearch,
  onRefresh,
  refreshing = false,
  emptyIcon,
  emptyTitle = "No items",
  emptyDescription,
  emptyAction,
  loading = false,
  skeletonCount = 5,
  header,
  edges = ["bottom"],
  style: styleOverride,
}: ListScreenProps<T>) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const [searchQuery, setSearchQuery] = useState("");

  const handleSearch = useCallback(
    (query: string) => {
      setSearchQuery(query);
      onSearch?.(query);
    },
    [onSearch]
  );

  // Stable list plumbing (declared before any early return for Rules of Hooks).
  const renderRow = useCallback(
    ({ item, index }: { item: T; index: number }) => <>{renderItem(item, index)}</>,
    [renderItem]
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

  // The FlatList owns the scroll, so the bottom inset goes on its content (the
  // last row scrolls up out from under the home indicator); Screen takes the
  // other edges and paints the background.
  const insets = useWindowInsets();
  const { headerInset } = useScreenChrome();
  const handleScroll = useScreenScrollHandler();
  const topHeaderInset = !edges.includes("top") && headerInset > 0 ? headerInset : 0;
  const bottomInset = edges.includes("bottom") ? insets.bottom : 0;
  const screenEdges = edges.filter((edge) => edge !== "bottom");

  // Loading state
  if (loading) {
    return (
      <Screen edges={edges} padded={false} style={styleOverride} testID="list-screen">
        <View style={styles.column}>
          {header}
          {searchable && (
            <View style={styles.searchContainer}>
              <TextInput
                placeholder={searchPlaceholder}
                value=""
                editable={false}
                leftElement={<Icon name="search" size={18} color={theme.colors.mutedForeground} />}
              />
            </View>
          )}
          <View style={styles.skeletonList}>
            {Array.from({ length: skeletonCount }).map((_, i) => (
              <View key={i} style={styles.skeletonItem}>
                <Skeleton width={40} height={40} borderRadius={spacing.radiusMd} />
                <View style={styles.skeletonText}>
                  <Skeleton width="70%" height={16} />
                  <Skeleton width="40%" height={12} />
                </View>
              </View>
            ))}
          </View>
        </View>
      </Screen>
    );
  }

  // Empty state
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

  // An element, not a component. A component defined here closes over the
  // query, so it would be a new type on every keystroke: the list would remount
  // its header and the search field would lose focus after each character.
  const listHeader = (
    <>
      {header}
      {searchable && (
        <View style={styles.searchContainer}>
          <TextInput
            placeholder={searchPlaceholder}
            value={searchQuery}
            onChangeText={handleSearch}
            leftElement={<Icon name="search" size={18} color={theme.colors.mutedForeground} />}
          />
        </View>
      )}
    </>
  );

  return (
    <Screen edges={screenEdges} padded={false} headerInset="none" style={styleOverride} testID="list-screen">
      <NativeHeaderFlatList
        data={data}
        keyExtractor={keyExtractor}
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
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
        testID="list-screen-list"
      />
    </Screen>
  );
}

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
    searchContainer: {
      paddingHorizontal: spacing.screenPadding,
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
    },
    emptyFlatList: {
      flexGrow: 1,
    },
    emptyContainer: {
      flex: 1,
    },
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
  });

const themedStyles = createThemedStyles(createStyles);
