import React, { ReactNode, useCallback, useMemo } from "react";
import {
  Platform,
  View,
  RefreshControl,
  StyleSheet,
  StyleProp,
  ViewStyle,
  useWindowDimensions,
  type AccessibilityActionEvent,
} from "react-native";
import { useHydrated, useTheme, useWindowInsets } from "@mrmeg/expo-ui/hooks";
import { notify, useScreenChrome, useScreenScrollHandler } from "@mrmeg/expo-ui/state";
import { NativeHeaderSectionList } from "@/client/lib/navigation/nativeHeaderScroll";
import { spacing } from "@mrmeg/expo-ui/constants";
import { EyebrowText } from "@mrmeg/expo-ui/components/StyledText";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { IconButton } from "@mrmeg/expo-ui/components/IconButton";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import type { IconName } from "@mrmeg/expo-ui/components/Icon";
import { Skeleton } from "@mrmeg/expo-ui/components/Skeleton";
import {
  Item,
  ItemActions,
  ItemMedia,
  ItemContent,
  ItemTitle,
  ItemDescription,
} from "@mrmeg/expo-ui/components/Item";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface NotificationItem {
  id: string;
  /** What kind of notification this is (a comment, an export, a sign-in). */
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
  /**
   * Archives one notification. Each row then shows an archive button, and
   * screen readers get an "Archive" action on the row.
   */
  onArchive?: (notification: NotificationItem) => void;
  /**
   * Puts an archived notification back. When set, archiving shows a toast with
   * an Undo action that calls it.
   */
  onRestore?: (notification: NotificationItem) => void;
  onMarkAllRead?: () => void;
  loading?: boolean;
  skeletonCount?: number;
  /** Only when it tells this state from another. None by default. */
  emptyIcon?: IconName;
  emptyTitle?: string;
  emptyDescription?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  header?: ReactNode;
  /**
   * Locale for day labels and dates (`"en-US"`, `"es"`). Defaults to the
   * device's locale.
   */
  locale?: string;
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

function formatSectionTitle(date: Date, now: Date, locale: string | undefined): string {
  if (isSameDay(date, now)) return "Today";

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameDay(date, yesterday)) return "Yesterday";

  return date.toLocaleDateString(locale, { month: "long", day: "numeric" });
}

function formatRelativeTime(date: Date, now: Date, locale: string | undefined): string {
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffSec < 60) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;

  return date.toLocaleDateString(locale, { month: "short", day: "numeric" });
}

function groupNotifications(
  items: NotificationItem[],
  now: Date,
  locale: string | undefined,
): NotificationSection[] {
  const sorted = [...items].sort(
    (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
  );

  const groups = new Map<string, NotificationItem[]>();

  for (const item of sorted) {
    const key = formatSectionTitle(item.timestamp, now, locale);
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

const ARCHIVE_ACTION = "archive";

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/** iOS's largest standard text size; every accessibility size is past it. */
const LARGE_TEXT_SCALE = 1.35;

export function NotificationListScreen({
  notifications,
  onNotificationPress,
  onArchive,
  onRestore,
  onMarkAllRead,
  loading = false,
  skeletonCount = 5,
  emptyIcon,
  emptyTitle = "All caught up",
  emptyDescription,
  onRefresh,
  refreshing = false,
  header,
  locale,
  style: styleOverride,
  edges = ["bottom"],
  testID = "notifications-screen",
}: NotificationListScreenProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  // Past iOS's largest standard text size (1.35) a title beside its
  // timestamp would break a letter per line: the timestamp moves under it.
  const largeText = useWindowDimensions().fontScale > LARGE_TEXT_SCALE;

  // Day labels and "5m ago" depend on the clock, the time zone and the locale,
  // none of which the server shares with the browser. On a server-rendered web
  // route the server HTML and the hydration pass show the skeleton instead, and
  // the list renders in the first client render after it. Native never
  // hydrates, so it renders the list at once.
  const hydrated = useHydrated();

  // The list owns the scroll, so the bottom inset goes on its content (the
  // last row scrolls up out from under the home indicator); Screen takes the
  // other edges and paints the background.
  const insets = useWindowInsets();
  const { headerInset } = useScreenChrome();
  const handleScroll = useScreenScrollHandler();
  const topHeaderInset = !edges.includes("top") && headerInset > 0 ? headerInset : 0;
  const bottomInset = edges.includes("bottom") ? insets.bottom : 0;
  const listEdges = edges.filter((edge) => edge !== "bottom");

  // One clock reading per render, so the day labels and relative times agree.
  const now = hydrated ? new Date() : null;

  const sections = now ? groupNotifications(notifications, now, locale) : [];

  const handleArchive = useCallback(
    (item: NotificationItem) => {
      if (!onArchive) return;
      onArchive(item);
      notify({
        type: "info",
        title: "Notification archived",
        position: "bottom",
        ...(onRestore ? { action: { label: "Undo", onPress: () => onRestore(item) } } : null),
      });
    },
    [onArchive, onRestore]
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
  // Loading skeleton (also the server render; see `hydrated` above)
  // -----------------------------------------------------------------------

  if (loading || !now) {
    return (
      <Screen edges={edges} padded={false} style={styleOverride} testID={testID}>
        <View style={styles.column}>
          {header}
          <View style={styles.skeletonList} testID="notifications-skeleton">
            {Array.from({ length: skeletonCount }).map((_, i) => (
              <View key={i} style={styles.skeletonItem}>
                <Skeleton width={40} height={40} circle />
                <View style={styles.skeletonText}>
                  <Skeleton width="60%" height={14} />
                  <Skeleton width="85%" height={12} />
                </View>
              </View>
            ))}
          </View>
        </View>
      </Screen>
    );
  }

  // -----------------------------------------------------------------------
  // Renderers
  // -----------------------------------------------------------------------

  const renderEmpty = () => (
    <EmptyState
      style={styles.emptyContainer}
      align="leading"
      icon={emptyIcon}
      title={emptyTitle}
      description={emptyDescription}
    />
  );

  const renderSectionHeader = ({
    section,
  }: {
    section: NotificationSection;
  }) => (
    <View style={styles.sectionHeader}>
      <EyebrowText
        accessibilityRole="header"
        // The page's title is its <h1>. Without a level, web would make each group another one.
        {...(Platform.OS === "web" ? { "aria-level": 2 } : null)}
        style={{ color: theme.colors.mutedForeground }}
      >
        {section.title}
      </EyebrowText>
    </View>
  );

  const renderItem = ({
    item,
    index,
    section,
  }: {
    item: NotificationItem;
    index: number;
    section: NotificationSection;
  }) => {
    const time = formatRelativeTime(item.timestamp, now, locale);
    return (
      <Item
        testID={`notification-${item.id}`}
        onPress={onNotificationPress ? () => onNotificationPress(item) : undefined}
        // A pressable row is one accessible element, so the archive button
        // inside it is out of reach for a screen reader: the row offers the
        // same action through the actions rotor / menu.
        accessibilityLabel={`${item.read ? "" : "Unread. "}${item.title}. ${item.body}. ${time}`}
        accessibilityActions={onArchive ? [{ name: ARCHIVE_ACTION, label: "Archive" }] : undefined}
        onAccessibilityAction={
          onArchive
            ? (event: AccessibilityActionEvent) => {
              if (event.nativeEvent.actionName === ARCHIVE_ACTION) handleArchive(item);
            }
            : undefined
        }
        separator={index < section.data.length - 1}
      >
        {/* The glyph names the kind of notification, which is what a reader
            scans the list for. */}
        <ItemMedia icon={item.icon} iconColor="foreground" />

        <ItemContent style={styles.rowContent}>
          <View style={[styles.rowTitleLine, largeText && styles.rowTitleLineWrap]}>
            <ItemTitle
              fontWeight={item.read ? "medium" : "semibold"}
              style={largeText ? undefined : styles.rowTitle}
            >
              {item.title}
            </ItemTitle>
            <ItemDescription>{time}</ItemDescription>
          </View>
          <ItemDescription numberOfLines={2}>{item.body}</ItemDescription>
        </ItemContent>

        {(!item.read || onArchive) && (
          <ItemActions>
            {!item.read && (
              <View
                style={styles.unreadDot}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
            )}
            {onArchive && (
              <IconButton
                icon="archive"
                size="sm"
                accessibilityLabel={`Archive ${item.title}`}
                onPress={() => handleArchive(item)}
              />
            )}
          </ItemActions>
        )}
      </Item>
    );
  };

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
      <NativeHeaderSectionList
        testID="notifications-list"
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={[
          styles.column,
          notifications.length === 0 && styles.emptyList,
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
    // Wide screens cap and centre the column instead of boxing it.
    column: {
      width: "100%",
      maxWidth: 640,
      alignSelf: "center",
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
    rowContent: {
      gap: spacing.xxs,
    },
    rowTitleLine: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: spacing.sm,
    },
    rowTitle: {
      flex: 1,
    },
    // At an accessibility text size the title takes the line and the
    // timestamp sits under it. A wrapping row is not enough: beside a
    // timestamp that cannot shrink, the title is squeezed to a letter a line.
    rowTitleLineWrap: {
      flexDirection: "column",
      alignItems: "flex-start",
      gap: spacing.xxs,
    },
    // `link` rather than `accent`: the dot is a status mark and needs 3:1
    // against the row, which the light accent does not reach.
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: spacing.radiusFull,
      backgroundColor: theme.colors.link,
    },

    // Empty state
    emptyContainer: {
      flex: 1,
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
