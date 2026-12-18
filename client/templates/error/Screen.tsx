import React, { ReactNode } from "react";
import {
  View,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { IconName } from "@mrmeg/expo-ui/components/Icon";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ErrorVariant = "not-found" | "offline" | "maintenance" | "permission-denied" | "generic";

export interface ErrorScreenAction {
  label: string;
  onPress: () => void;
}

export interface ErrorScreenProps {
  /** Error variant controlling default icon, title, and description */
  variant?: ErrorVariant;
  /** Override the variant's default icon */
  icon?: IconName;
  /** Override the variant's default title */
  title?: string;
  /** Override the variant's default description */
  description?: string;
  /** Primary action button (e.g. Try again, Go back) */
  primaryAction?: ErrorScreenAction;
  /** Secondary action button (e.g. Go home, Request access) */
  secondaryAction?: ErrorScreenAction;
  /** Shown below description for "maintenance" variant (e.g. "Back by 3:00 PM EST") */
  estimatedReturn?: string;
  /** Content above the centered message, inside the screen's insets. */
  header?: ReactNode;
  /**
   * Safe-area edges this screen owns (see `Screen`). Defaults to top and
   * bottom, for a screen with no header; pass `["bottom"]` under a Stack header.
   */
  edges?: ScreenEdges;
  /** Container style override */
  style?: StyleProp<ViewStyle>;
}

// ---------------------------------------------------------------------------
// Variant defaults
// ---------------------------------------------------------------------------

const VARIANT_DEFAULTS: Record<ErrorVariant, { icon: IconName; title: string; description: string }> = {
  "not-found": {
    icon: "search",
    title: "Page not found",
    description: "The page you're looking for doesn't exist or has been moved.",
  },
  offline: {
    icon: "wifi-off",
    title: "You're offline",
    description: "Check your internet connection and try again.",
  },
  maintenance: {
    icon: "wrench",
    title: "Under maintenance",
    description: "We're making improvements. We'll be back shortly.",
  },
  "permission-denied": {
    icon: "shield-off",
    title: "Access restricted",
    description: "You don't have permission to view this page.",
  },
  generic: {
    icon: "circle-exclamation-point",
    title: "Something went wrong",
    description: "An unexpected error occurred. Please try again.",
  },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ErrorScreen({
  variant = "generic",
  icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  estimatedReturn,
  header,
  edges = ["top", "bottom"],
  style: styleOverride,
}: ErrorScreenProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  const defaults = VARIANT_DEFAULTS[variant];
  const resolvedIcon = icon ?? defaults.icon;
  const resolvedTitle = title ?? defaults.title;
  const resolvedDescription = description ?? defaults.description;

  return (
    // It scrolls: the message centres between the header slot and the bottom
    // when it fits, and the page scrolls when it does not (a large text size)
    // instead of drawing the message over the header.
    <Screen
      edges={edges}
      scroll
      scrollComponent={NativeHeaderScrollView}
      style={styleOverride}
      contentContainerStyle={styles.content}
      testID="error-screen"
    >
      {header}

      {/* Top spacer */}
      <View style={styles.spacer} />

      <EmptyState
        icon={resolvedIcon}
        iconSize={48}
        title={resolvedTitle}
        description={resolvedDescription}
      >
        {variant === "maintenance" && estimatedReturn && (
          <SansSerifText size="sm" style={styles.estimatedReturn}>
            {estimatedReturn}
          </SansSerifText>
        )}

        {/* Actions */}
        {(primaryAction || secondaryAction) && (
          <View style={styles.actions}>
            {primaryAction && (
              <Button onPress={primaryAction.onPress} text={primaryAction.label} style={styles.actionButton} />
            )}
            {secondaryAction && (
              <Button preset="ghost" onPress={secondaryAction.onPress} text={secondaryAction.label} style={styles.actionButton} />
            )}
          </View>
        )}
      </EmptyState>

      {/* Bottom spacer */}
      <View style={styles.spacer} />
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

function createStyles(theme: Theme) {
  return StyleSheet.create({
    content: {
      flexGrow: 1,
    },
    spacer: {
      flex: 1,
    },
    estimatedReturn: {
      color: theme.colors.mutedForeground,
      textAlign: "center",
      marginTop: spacing.xs,
    },
    actions: {
      alignItems: "center",
      gap: spacing.sm,
      marginTop: spacing.xl,
    },
    actionButton: {
      alignSelf: "center",
    },
  });
}

const themedStyles = createThemedStyles(createStyles);
