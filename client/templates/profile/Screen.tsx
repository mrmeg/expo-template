import React, { ReactNode } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  StyleProp,
  ViewStyle,
  useWindowDimensions,
} from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText, SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import { SectionHeader } from "@mrmeg/expo-ui/components/SectionHeader";
import { Icon, type IconName } from "@mrmeg/expo-ui/components/Icon";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Badge } from "@mrmeg/expo-ui/components/Badge";
import { Avatar } from "@mrmeg/expo-ui/components/Avatar";
import {
  Item,
  ItemGroup,
  ItemMedia,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@mrmeg/expo-ui/components/Item";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A real count about this person (projects, posts). Never a rating or a follower count you made up. */
export interface ProfileStat {
  value: string;
  label: string;
}

export interface ProfileAction {
  label: string;
  preset?: "default" | "outline" | "ghost" | "destructive" | "secondary";
  onPress: () => void;
}

export interface ProfileInfoItem {
  /** A leading glyph, only when it tells rows apart better than their labels do. */
  icon?: IconName;
  label: string;
  value?: string;
  onPress?: () => void;
}

export interface ProfileSection {
  title: string;
  items: ProfileInfoItem[];
}

export interface ProfileScreenProps {
  name: string;
  subtitle?: string;
  badge?: string;
  /** Profile photo; the initials of `name` show while it loads or when it is missing. */
  avatarSource?: React.ComponentProps<typeof Avatar>["source"];
  /** Replaces the avatar entirely. */
  avatarContent?: ReactNode;
  stats?: ProfileStat[];
  actions?: ProfileAction[];
  sections?: ProfileSection[];
  /** Safe-area edges this screen owns (see `Screen`); default bottom only (under a Stack header). */
  edges?: ScreenEdges;
  style?: StyleProp<ViewStyle>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/** iOS's largest standard text size; every accessibility size is past it. */
const LARGE_TEXT_SCALE = 1.35;

export function ProfileScreen({
  name,
  subtitle,
  badge,
  avatarSource,
  avatarContent,
  stats,
  actions,
  sections,
  edges = ["bottom"],
  style: styleOverride,
}: ProfileScreenProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  // Two labels side by side do not fit a phone past iOS's largest standard
  // text size (1.35): the actions stack, each on its own line.
  const largeText = useWindowDimensions().fontScale > LARGE_TEXT_SCALE;

  return (
    <Screen
      edges={edges}
      scroll
      scrollComponent={NativeHeaderScrollView}
      padded={false}
      style={styleOverride}
      contentContainerStyle={styles.content}
      scrollProps={{ showsVerticalScrollIndicator: false }}
      testID="profile-screen"
    >
        {/* Avatar + Name */}
        <View style={styles.hero}>
          <View style={styles.avatar}>
            {avatarContent || <Avatar name={name} source={avatarSource} size={AVATAR_SIZE} />}
          </View>

          <View>
            <SectionHeader align="center" title={name} description={subtitle} />

            {badge && (
              <Badge variant="outline" style={styles.badge}>
                {badge}
              </Badge>
            )}
          </View>
        </View>

        {/* Stats Row: flat, on the screen gutter; no panel around it */}
        {stats && stats.length > 0 && (
          <View style={styles.statsRow}>
            {stats.map((stat) => (
              <View key={stat.label} style={styles.statItem}>
                <SansSerifBoldText size="xl" style={styles.statValue}>{stat.value}</SansSerifBoldText>
                <SansSerifText size="sm" style={styles.statLabel}>{stat.label}</SansSerifText>
              </View>
            ))}
          </View>
        )}

        {/* Action Buttons */}
        {actions && actions.length > 0 && (
          <View style={[styles.actions, largeText && styles.actionsStacked]}>
            {actions.map((action) => (
              <Button
                key={action.label}
                preset={action.preset || "default"}
                onPress={action.onPress}
                size="lg"
                style={largeText ? undefined : styles.actionButton}
                text={action.label}
              />
            ))}
          </View>
        )}

        {/* Info Sections: full-width rows that carry their own 16pt inset */}
        {sections?.map((section) => (
          <ItemGroup key={section.title} title={section.title}>
            {section.items.map((item) => (
              <Item key={item.label} onPress={item.onPress}>
                {item.icon && <ItemMedia icon={item.icon} iconColor="foreground" />}
                <ItemContent>
                  <ItemTitle>{item.label}</ItemTitle>
                </ItemContent>
                <ItemActions>
                  {item.value && <ItemDescription>{item.value}</ItemDescription>}
                  {item.onPress && (
                    <Icon name="chevron-right" color={theme.colors.mutedForeground} size={20} />
                  )}
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        ))}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

// Wide screens cap and centre the column instead of boxing it.
const MAX_CONTENT_WIDTH = 640;
const AVATAR_SIZE = 88;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // No horizontal padding here: the hero, stats, and actions pad themselves
    // and the rows carry their own inset, so the screen has one 16pt gutter.
    content: {
      width: "100%",
      maxWidth: MAX_CONTENT_WIDTH,
      alignSelf: "center",
      paddingTop: spacing.xl,
      paddingBottom: spacing.xxl,
      gap: spacing.sectionSpacing,
    },
    hero: {
      alignItems: "center",
      paddingHorizontal: spacing.screenPadding,
    },
    avatar: {
      marginBottom: spacing.md,
    },
    badge: {
      marginTop: spacing.sm,
      alignSelf: "center",
    },
    statsRow: {
      flexDirection: "row",
      paddingHorizontal: spacing.screenPadding,
    },
    statItem: {
      flex: 1,
      alignItems: "center",
      gap: spacing.xxs,
    },
    statValue: {
      color: theme.colors.foreground,
    },
    statLabel: {
      color: theme.colors.mutedForeground,
    },
    actions: {
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.screenPadding,
    },
    actionsStacked: {
      flexDirection: "column",
    },
    actionButton: {
      flex: 1,
    },
  });

const themedStyles = createThemedStyles(createStyles);
