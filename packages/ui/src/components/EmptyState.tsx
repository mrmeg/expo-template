import React from "react";
import { View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { SansSerifBoldText, SansSerifText } from "./StyledText";
import { Button, type ButtonProps } from "./Button";
import { Icon, type IconName } from "./Icon";
import { useTheme } from "../hooks/useTheme";
import { shapeRadius, useShape } from "../hooks/useShape";
import { spacing } from "../constants/spacing";
import { createThemedStyles } from "../lib/themedStyles";
import type { Theme } from "../constants/colors";

export interface EmptyStateProps {
  /** Icon name to display */
  icon?: IconName;
  /** Icon size in pixels */
  iconSize?: number;
  /**
   * Fills the icon's slot with the muted rounded square. Off by default, so
   * the icon is a bare glyph above the title.
   * @default false
   */
  tile?: boolean;
  /** Title text */
  title: string;
  /** Description text */
  description?: string;
  /** CTA button label */
  actionLabel?: string;
  /** CTA button press handler */
  onAction?: () => void;
  /** Button preset variant */
  actionPreset?: ButtonProps["preset"];
  /** Custom style override */
  style?: StyleProp<ViewStyle>;
  /** Custom children below description / above action */
  children?: React.ReactNode;
  /**
   * Wraps the state in a dashed-border container with generous padding —
   * the "empty slot" pattern. Use it where the state is the page's content
   * region, never inside a `Card` or `ItemGroup` (a box in a box).
   * @default false
   */
  bordered?: boolean;
  /** Test ID on the root view. */
  testID?: string;
}

/**
 * EmptyState Component
 *
 * Displays a centered placeholder for empty lists, search results,
 * or blank screens. Works well as FlatList's ListEmptyComponent.
 *
 * @example
 * ```tsx
 * <EmptyState
 *   icon="inbox"
 *   title="No messages"
 *   description="You don't have any messages yet."
 *   actionLabel="Compose"
 *   onAction={() => router.push("/compose")}
 * />
 * ```
 */
export function EmptyState({
  icon,
  iconSize = spacing.iconMd,
  tile = false,
  title,
  description,
  actionLabel,
  onAction,
  actionPreset = "default",
  style,
  children,
  bordered = false,
  testID,
}: EmptyStateProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  // Host-app `setShape({ card })` shapes the bordered frame like a Card.
  const cardRadius = shapeRadius(useShape("card"));

  return (
    <View testID={testID} style={[styles.container, bordered && styles.bordered, bordered && cardRadius, style]}>
      {!!icon && (
        <View style={[styles.iconWrapper, tile && styles.iconTile]}>
          <Icon name={icon} size={iconSize} color={theme.colors.mutedForeground} />
        </View>
      )}

      <SansSerifBoldText selectable={false} size="lg" style={styles.title}>{title}</SansSerifBoldText>

      {!!description && (
        <SansSerifText selectable={false} size="base" style={styles.description}>{description}</SansSerifText>
      )}

      {children}

      {!!actionLabel && onAction && (
        <Button
          preset={actionPreset}
          onPress={onAction}
          text={actionLabel}
          style={styles.action}
        />
      )}
    </View>
  );
}

const MEDIA_SIZE = 56;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: spacing.xl,
      paddingHorizontal: spacing.lg,
    },
    bordered: {
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: theme.colors.border,
      borderRadius: spacing.radiusLg,
      padding: spacing.lg,
    },
    iconWrapper: {
      width: MEDIA_SIZE,
      height: MEDIA_SIZE,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: spacing.md,
    },
    // The opt-in tile: the muted rounded square behind the glyph.
    // radiusMd here — the tokens/radius-rebase spec (which would bump this
    // to radiusLg) hasn't landed on this branch.
    iconTile: {
      borderRadius: spacing.radiusMd,
      backgroundColor: theme.colors.muted,
    },
    title: {
      // fontSize/lineHeight/letterSpacing now come from StyledText's "lg"
      // token (18/27/-0.09) via the size prop below, so this picks up the
      // shared letter-spacing scale instead of a hardcoded 0.
      color: theme.colors.foreground,
      textAlign: "center",
    },
    description: {
      // fontSize/lineHeight/letterSpacing now come from StyledText's "base"
      // token (14/21/0) via the size prop below.
      color: theme.colors.mutedForeground,
      textAlign: "center",
      marginTop: spacing.sm,
      maxWidth: 280,
    },
    action: {
      marginTop: spacing.lg,
      alignSelf: "center",
    },
  });

const themedStyles = /*#__PURE__*/ createThemedStyles(createStyles);
