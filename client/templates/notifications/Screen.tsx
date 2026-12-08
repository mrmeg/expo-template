import React, { ReactNode, useCallback, useMemo } from "react";
import {
  View,
  SectionList,
  RefreshControl,
  Pressable,
  StyleSheet,
  Platform,
  StyleProp,
  ViewStyle,
} from "react-native";
import { AnimatedView } from "@mrmeg/expo-ui/components/AnimatedView";
import { useTheme, useWindowInsets } from "@mrmeg/expo-ui/hooks";
import { useScreenChrome, useScreenScrollHandler } from "@mrmeg/expo-ui/state";
import { STAGGER_DELAY } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText, SansSerifBoldText, EyebrowText } from "@mrmeg/expo-ui/components/StyledText";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Icon, type IconName } from "@mrmeg/expo-ui/components/Icon";
import { Skeleton } from "@mrmeg/expo-ui/components/Skeleton";
import { ItemMedia, ItemContent, ItemTitle, ItemDescription } from "@mrmeg/expo-ui/components/Item";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface NotificationItem {
  id: string;
  icon: IconName;
  title: string;
  body: string;
  timestamp: Date;
  read: boolean;
  data?: Record<string, unknown>;
}

interface NotificationSection {
  title: string;
  data: NotificationItem[];
}

export interface NotificationListScreenProps {
  notifications: NotificationItem[];
  onNotificationPress?: (notification: NotificationItem) => void;
  onArchive?: (notification: NotificationItem) => void;
  onDelete?: (notification: NotificationItem) => void;
  onMarkAllRead?: () => void;
  loading?: boolean;
  skeletonCount?: number;
  emptyIcon?: IconName;
  emptyTitle?: string;
  emptyDescription?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  header?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Safe-area edges this screen owns (see `Screen`); default bottom only (under a Stack header). */
  edges?: ScreenEdges;
  testID?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatSectionTitle(date: Date): string {
  const now = new Date();
  if (isSameDay(date, now)) return "TODAY";

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameDay(date, yesterday)) return "YESTERDAY";

  return date
    .toLocaleDateString("en-US", { month: "long", day: "numeric" })
    .toUpperCase();
}

function formatRelativeTime(date: Date): string {
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffSec < 60) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;

  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function groupNotifications(items: NotificationItem[]): NotificationSection[] {
  const sorted = [...items].sort(
    (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
  );

  const groups = new Map<string, NotificationItem[]>();

  for (const item of sorted) {
    const key = formatSectionTitle(item.timestamp);
    const existing = groups.get(key);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(key, [item]);
    }
  }

  return Array.from(groups.entries()).map(([title, data]) => ({
    title,
    data,
  }));
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function NotificationListScreen({
  notifications,
  onNotificationPress,
  onArchive,
  onDelete,
  onMarkAllRead,
  loading = false,
  skeletonCount = 5,
  emptyIcon = "bell-off",
  emptyTitle = "All caught up!",
  emptyDescription,
  onRefresh,
  refreshing = false,
  header,
  style: styleOverride,
  edges = ["bottom"],
  testID = "notifications-screen",
}: NotificationListScreenProps) {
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

  const sections = useMemo(
    () => groupNotifications(notifications),
    [notifications]
  );

  const handlePress = useCallback(
    (item: NotificationItem) => {
      onNotificationPress?.(item);
    },
    [onNotificationPress]
  );

  const handleLongPress = useCallback(
    (item: NotificationItem) => {
      onArchive?.(item);
    },
    [onArchive]
  );

  // Memoize the refresh control so the list doesn't get a fresh element every
  // render. Declared before the early return to satisfy the Rules of Hooks.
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

  // -----------------------------------------------------------------------
  // Loading skeleton
  // -----------------------------------------------------------------------

  if (loading) {
    return (
      <Screen edges={edges} padded={false} style={styleOverride} testID={testID}>
        {header}
        <View style={styles.skeletonList}>
          {Array.from({ length: skeletonCount }).map((_, i) => (
            <View key={i} style={styles.skeletonItem}>
              <Skeleton width={36} height={36} circle />
              <View style={styles.skeletonText}>
                <Skeleton width="60%" height={14} />
                <Skeleton width="85%" height={12} />
              </View>
            </View>
          ))}
        </View>
      </Screen>
    );
  }

  // -----------------------------------------------------------------------
  // Empty state
  // -----------------------------------------------------------------------

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIconContainer}>
        <Icon name={emptyIcon} size={48} color={theme.colors.mutedForeground} />
      </View>
      <SansSerifBoldText size="lg" style={styles.emptyTitle}>
        {emptyTitle}
      </SansSerifBoldText>
      {emptyDescription && (
        <SansSerifText size="base" style={styles.emptyDescription}>
          {emptyDescription}
        </SansSerifText>
      )}
    </View>
  );

  // -----------------------------------------------------------------------
  // Renderers
  // -----------------------------------------------------------------------

  const renderSectionHeader = ({
    section,
  }: {
    section: NotificationSection;
  }) => (
    <View style={styles.sectionHeader}>
      <EyebrowText style={{ color: theme.colors.mutedForeground }}>
        {section.title}
      </EyebrowText>
    </View>
  );

  const renderItem = ({
    item,
    index,
  }: {
    item: NotificationItem;
    index: number;
  }) => (
    <AnimatedView
      type="fadeSlideUp"
      delay={Math.min(index, 10) * STAGGER_DELAY}
    >
      <Pressable
        onPress={() => handlePress(item)}
        onLongPress={() => handleLongPress(item)}
        style={
          Platform.OS === "web"
            ? {
              ...StyleSheet.flatten([
                styles.row,
                !item.read && styles.rowUnread,
              ]),
              cursor: "pointer" as any,
            }
            : StyleSheet.flatten([styles.row, !item.read && styles.rowUnread])
        }
      >
        <ItemMedia icon={item.icon} iconColor="foreground" />

        <ItemContent style={styles.rowContent}>
          <View style={styles.rowTitleLine}>
            <ItemTitle
              fontWeight={item.read ? "medium" : "semibold"}
              style={styles.rowTitle}
              numberOfLines={1}
            >
              {item.title}
            </ItemTitle>
            <SansSerifText size="sm" style={styles.rowTime}>
              {formatRelativeTime(item.timestamp)}
            </SansSerifText>
          </View>
          <ItemDescription numberOfLines={2}>{item.body}</ItemDescription>
        </ItemContent>

        {!item.read && <View style={styles.unreadDot} />}
      </Pressable>
    </AnimatedView>
  );

  // -----------------------------------------------------------------------
  // Main render
  // -----------------------------------------------------------------------

  const listHeader = (
    <>
      {header}
      {onMarkAllRead && notifications.some((n) => !n.read) && (
        <View style={styles.markAllContainer}>
          <Button preset="ghost" size="sm" text="Mark all as read" onPress={onMarkAllRead} />
        </View>
      )}
    </>
  );

  return (
    <Screen edges={listEdges} padded={false} headerInset="none" style={styleOverride} testID={testID}>
      <SectionList
        testID="notifications-list"
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={[
          notifications.length === 0 ? styles.emptyList : styles.listContent,
          topHeaderInset > 0 ? { paddingTop: topHeaderInset } : null,
          { paddingBottom: (notifications.length === 0 ? 0 : spacing.xxl) + bottomInset },
        ]}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
        refreshControl={refreshControl}
      />
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    listContent: {
      paddingBottom: spacing.xxl,
    },
    emptyList: {
      flexGrow: 1,
    },

    // Mark all read
    markAllContainer: {
      flexDirection: "row",
      justifyContent: "flex-end",
      paddingHorizontal: spacing.screenPadding,
      paddingTop: spacing.sm,
    },

    // Section headers
    sectionHeader: {
      paddingHorizontal: spacing.screenPadding,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xs,
      backgroundColor: theme.colors.background,
    },
    // Notification row
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.rowPaddingX,
      gap: spacing.md,
    },
    rowUnread: {
      backgroundColor: theme.colors.card,
    },
    rowContent: {
      gap: spacing.xxs,
    },
    rowTitleLine: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.sm,
    },
    rowTitle: {
      flex: 1,
    },
    rowTime: {
      color: theme.colors.mutedForeground,
    },
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: spacing.radiusFull,
      backgroundColor: theme.colors.accent,
    },

    // Empty state
    emptyContainer: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.xxxl,
    },
    emptyIconContainer: {
      width: 80,
      height: 80,
      borderRadius: spacing.radiusFull,
      backgroundColor: theme.colors.muted,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: spacing.lg,
    },
    emptyTitle: {
      color: theme.colors.foreground,
      marginBottom: spacing.xs,
    },
    emptyDescription: {
      color: theme.colors.mutedForeground,
      textAlign: "center",
    },

    // Skeleton
    skeletonList: {
      paddingHorizontal: spacing.screenPadding,
      paddingTop: spacing.md,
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
