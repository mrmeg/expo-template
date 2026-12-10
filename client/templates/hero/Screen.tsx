import React from "react";
import { View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { Image, type ImageSource } from "expo-image";
import { useTheme, useWindowInsets } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SectionHeader } from "@mrmeg/expo-ui/components/SectionHeader";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type HeroLayout = "centered" | "fullBleed";

export interface HeroAction {
  label: string;
  onPress: () => void;
}

export interface HeroScreenProps {
  /** Layout variant. @default "centered" */
  layout?: HeroLayout;
  /** Hero title, rendered at display size. */
  title: string;
  /** Supporting copy below the title. */
  description?: string;
  /** The one action, rendered as the filled button. */
  primaryAction?: HeroAction;
  /**
   * A second action, rendered as an outline button beside the first. Leave it
   * out unless the screen offers two real, different choices.
   */
  secondaryAction?: HeroAction;
  /**
   * Background/illustration image. Required for `layout="fullBleed"` (the
   * scrim needs something to sit on top of); optional for `layout="centered"`,
   * where it renders above the text block instead of behind it.
   */
  image?: ImageSource | string | number;
  /** Container style override. */
  style?: StyleProp<ViewStyle>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * HeroScreen
 *
 * Marketing/landing hero block, pitsi-ui block-anatomy style:
 * display title -> width-constrained description -> one action (a second
 * only when passed). `layout="centered"` stacks an optional image above the text on a
 * plain background; `layout="fullBleed"` renders the image edge-to-edge with
 * a flat scrim behind the text for readability.
 *
 * @example
 * ```tsx
 * <HeroScreen
 *   layout="centered"
 *   title="A starting point for your app"
 *   description="Sign-in, billing and media uploads are wired up, and a library of components covers the rest."
 *   primaryAction={{ label: "Create an account", onPress: () => {} }}
 * />
 * ```
 */
export function HeroScreen({
  layout = "centered",
  title,
  description,
  primaryAction,
  secondaryAction,
  image,
  style: styleOverride,
}: HeroScreenProps) {
  // The full-bleed layout runs under the status bar and home indicator, so it
  // reads the insets itself.
  const insets = useWindowInsets();
  const { theme, withAlpha } = useTheme();
  const styles = themedStyles(theme);

  const actions = (primaryAction || secondaryAction) && (
    <View style={styles.actions}>
      {primaryAction && (
        <Button size="lg" onPress={primaryAction.onPress} text={primaryAction.label} />
      )}
      {secondaryAction && (
        <Button preset="outline" size="lg" onPress={secondaryAction.onPress} text={secondaryAction.label} />
      )}
    </View>
  );

  if (layout === "fullBleed") {
    return (
      <View style={[styles.fullBleedContainer, styleOverride]}>
        {!!image && <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" />}
        <View
          style={[
            styles.scrim,
            { backgroundColor: withAlpha(theme.colors.background, theme.dark ? 0.55 : 0.6) },
          ]}
        />
        <View
          style={[
            styles.fullBleedContent,
            { paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xl },
          ]}
        >
          <SectionHeader align="center" title={title} description={description} />
          {actions}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.centeredContainer, styleOverride]}>
      {!!image && <Image source={image} style={styles.centeredImage} contentFit="cover" />}
      <SectionHeader align="center" title={title} description={description} />
      {actions}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // `flexGrow`, not `flex: 1`: the hero fills the space it is given and
    // grows past it when its text needs more (a large text size), instead of
    // squeezing to the space and drawing its text outside.
    // Centered layout
    centeredContainer: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.background,
      paddingHorizontal: spacing.screenPadding,
      paddingVertical: spacing.xxl,
      gap: spacing.lg,
    },
    centeredImage: {
      width: "100%",
      height: 200,
      borderRadius: spacing.radiusLg,
      marginBottom: spacing.md,
    },

    // Full-bleed layout
    fullBleedContainer: {
      flexGrow: 1,
      backgroundColor: theme.colors.background,
    },
    scrim: {
      ...StyleSheet.absoluteFill,
    },
    fullBleedContent: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing.screenPadding,
      gap: spacing.lg,
    },

    // Shared
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: spacing.sm,
      marginTop: spacing.md,
    },
  });

const themedStyles = createThemedStyles(createStyles);
