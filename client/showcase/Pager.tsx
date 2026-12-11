/**
 * Previous and next, at the foot of a component's or block's page.
 *
 * Reading the library in order used to mean going back to the grid after every
 * page. The two links walk the same order the grid shows, so "next" is the
 * card after the one that was opened.
 *
 * At accessibility text sizes the links stack and their names wrap, since half
 * the width cut "Checkbox" to "Check..".
 */

import React from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Link } from "expo-router";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

import { blurActiveElementOnWeb } from "@/client/features/navigation/blurActiveElementOnWeb";
import { linkPressableStyle } from "@/client/features/navigation/linkPressableStyle";

import { LARGE_TEXT_SCALE } from "./layout";

export interface PagerLink {
  label: string;
  href: string;
}

interface PagerProps {
  previous?: PagerLink;
  next?: PagerLink;
  testID?: string;
}

export function Pager({ previous, next, testID }: PagerProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const stacked = useWindowDimensions().fontScale > LARGE_TEXT_SCALE;

  if (!previous && !next) return null;

  const side = stacked ? styles.linkStacked : styles.linkHalf;
  const lines = stacked ? undefined : 1;
  // Side by side, an absent link still holds its half so the other keeps its edge.
  const placeholder = stacked ? null : <View style={styles.linkHalf} />;

  return (
    <View style={[styles.pager, stacked && styles.pagerStacked]} testID={testID}>
      {previous ? (
        // `replace`: paging is sideways, so Back returns to the grid, not through every page read.
        <Link href={previous.href as never} replace asChild>
          <Pressable
            onPressIn={blurActiveElementOnWeb}
            accessibilityRole="link"
            accessibilityLabel={`Previous: ${previous.label}`}
            testID={testID ? `${testID}-previous` : undefined}
            style={linkPressableStyle(styles.link, side)}
          >
            <Icon name="chevron-left" size={spacing.iconSm} color="mutedForeground" decorative />
            <View style={styles.text}>
              <SansSerifText size="sm" style={styles.direction}>Previous</SansSerifText>
              <SansSerifText size="base" fontWeight="medium" style={styles.label} numberOfLines={lines}>
                {previous.label}
              </SansSerifText>
            </View>
          </Pressable>
        </Link>
      ) : placeholder}
      {next ? (
        <Link href={next.href as never} replace asChild>
          <Pressable
            onPressIn={blurActiveElementOnWeb}
            accessibilityRole="link"
            accessibilityLabel={`Next: ${next.label}`}
            testID={testID ? `${testID}-next` : undefined}
            style={linkPressableStyle(styles.link, side, styles.linkNext)}
          >
            <View style={[styles.text, styles.textNext]}>
              <SansSerifText size="sm" style={styles.direction}>Next</SansSerifText>
              <SansSerifText size="base" fontWeight="medium" style={styles.label} numberOfLines={lines}>
                {next.label}
              </SansSerifText>
            </View>
            <Icon name="chevron-right" size={spacing.iconSm} color="mutedForeground" decorative />
          </Pressable>
        </Link>
      ) : placeholder}
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    pager: {
      flexDirection: "row",
      gap: spacing.md,
      marginTop: spacing.xl,
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    pagerStacked: {
      flexDirection: "column",
      gap: 0,
    },
    link: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      minHeight: spacing.touchTarget + spacing.sm,
    },
    linkHalf: {
      flex: 1,
      minWidth: 0,
    },
    linkStacked: {
      alignSelf: "stretch",
    },
    linkNext: {
      justifyContent: "flex-end",
    },
    text: {
      flexShrink: 1,
      minWidth: 0,
    },
    textNext: {
      alignItems: "flex-end",
    },
    direction: {
      color: theme.colors.mutedForeground,
    },
    label: {
      color: theme.colors.foreground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
