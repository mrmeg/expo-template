/**
 * The canvas a live component or block is shown on.
 *
 * One sunken surface with a hairline edge: enough to say "this is the thing
 * itself, the page around it is the gallery", and the only box on a gallery
 * page. Examples and blocks sit on a stage; headings, prop rows and code sit
 * flat on the page.
 */

import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useLitSurface, useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

interface StageProps {
  children: React.ReactNode;
  /**
   * `center` (default) sits the content in the middle at its own size.
   * `fill` gives it the stage's width, capped so a field or a bar stays a
   * believable size on a wide screen. `start` gives it the whole width with
   * nothing centred, for a run of examples that reads from the leading edge.
   * `bleed` removes the padding, for a block that paints its own.
   */
  layout?: "center" | "fill" | "start" | "bleed";
  /** Shortest the stage gets. A lone switch still gets a canvas, not a slot. */
  minHeight?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Stage({ children, layout = "center", minHeight = 176, style, testID }: StageProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  // Lumen lit: the stage catches the accent light across its top.
  const lit = useLitSurface("card");

  return (
    <View
      style={[styles.stage, lit, layout === "bleed" ? styles.bleed : styles.padded, { minHeight }, style]}
      testID={testID}
    >
      {layout === "fill" ? (
        <View style={styles.fill}>{children}</View>
      ) : layout === "start" ? (
        <View style={styles.start}>{children}</View>
      ) : (
        children
      )}
    </View>
  );
}

/** Widest a `fill` instance gets: about a phone's content width. */
export const STAGE_FILL_MAX_WIDTH = 420;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    stage: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: spacing.radiusLg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSunken,
      overflow: "hidden",
    },
    padded: {
      padding: spacing.lg,
    },
    bleed: {
      alignItems: "stretch",
    },
    // Centered by the stage; as wide as the stage up to the cap.
    fill: {
      width: "100%",
      maxWidth: STAGE_FILL_MAX_WIDTH,
    },
    start: {
      alignSelf: "stretch",
    },
  });

const themedStyles = createThemedStyles(createStyles);
