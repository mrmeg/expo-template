import React from "react";
import { View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SectionHeader } from "@mrmeg/expo-ui/components/SectionHeader";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface HeroBlockAction {
  label: string;
  onPress?: () => void;
}

export interface HeroBlockProps {
  /** Headline, rendered at title size. */
  title?: string;
  /** Supporting copy below the headline. */
  description?: string;
  /** The one action, rendered as the filled button. */
  primaryAction?: HeroBlockAction | null;
  /**
   * A second action, rendered as an outline button beside the first. None by
   * default: pass one only when the section offers two real, different choices.
   */
  secondaryAction?: HeroBlockAction | null;
  /** Container style override. */
  style?: StyleProp<ViewStyle>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * HeroBlock
 *
 * Marketing hero *section*: headline -> width-constrained
 * copy -> one action, centered (a second only when passed). Extracted from the hero template's `centered`
 * variant, minus the screen-level concerns (no `flex: 1`, no safe-area
 * insets) — a block is one section of a screen, so it sizes to its content
 * and lets the host screen own the scroll container and edge insets.
 *
 * Every prop has a default so the block previews with no configuration; the
 * default copy says it is placeholder text, so replace it with the product's
 * own words.
 *
 * @example
 * ```tsx
 * <HeroBlock
 *   title="A starting point for your app"
 *   description="Sign-in, billing and media uploads are wired up."
 *   primaryAction={{ label: "Create an account", onPress: () => router.push("/signup") }}
 * />
 * ```
 */
export function HeroBlock({
  title = "A starting point for your app",
  description = "A headline, supporting copy and one action. Replace this text with your own.",
  primaryAction = { label: "Get started" },
  secondaryAction = null,
  style: styleOverride,
}: HeroBlockProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  return (
    <View style={[styles.container, styleOverride]}>
      <SectionHeader
        align="center"
        title={title}
        description={description}
        style={styles.header}
      />

      {!!(primaryAction || secondaryAction) && (
        <View style={styles.actions}>
          {!!primaryAction && (
            <Button size="lg" onPress={primaryAction.onPress} text={primaryAction.label} />
          )}
          {!!secondaryAction && (
            <Button
              preset="outline"
              size="lg"
              onPress={secondaryAction.onPress}
              text={secondaryAction.label}
            />
          )}
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

// Module scope, not render time: theme-dependent styles created during render
// miss the stylesheet snapshot baked into the exported HTML, so the shell
// paints unstyled until the client re-inserts the rules.
const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      alignItems: "center",
      backgroundColor: theme.colors.background,
      paddingHorizontal: spacing.screenPadding,
      paddingVertical: spacing.xxl,
      gap: spacing.lg,
    },
    header: {
      maxWidth: 560,
    },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: spacing.sm,
    },
  });

const themedStyles = createThemedStyles(createStyles);
