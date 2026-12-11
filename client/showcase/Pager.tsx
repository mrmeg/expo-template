/**
 * Previous and next, at the foot of a component's or block's page.
 *
 * Reading the library in order used to mean going back to the grid after every
 * page. The two links walk the same order the grid shows, so "next" is the
 * card after the one that was opened.
 */

import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Link } from "expo-router";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

import { blurActiveElementOnWeb } from "@/client/features/navigation/blurActiveElementOnWeb";
import { linkPressableStyle } from "@/client/features/navigation/linkPressableStyle";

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

  if (!previous && !next) return null;

  return (
    <View style={styles.pager} testID={testID}>
      {previous ? (
        // `replace`: paging is sideways, so Back returns to the grid, not through every page read.
        <Link href={previous.href as never} replace asChild>
          <Pressable
            onPressIn={blurActiveElementOnWeb}
            accessibilityRole="link"
            accessibilityLabel={`Previous: ${previous.label}`}
            testID={testID ? `${testID}-previous` : undefined}
            style={linkPressableStyle(styles.link)}
          >
            <Icon name="chevron-left" size={spacing.iconSm} color="mutedForeground" decorative />
            <View style={styles.text}>
              <SansSerifText size="sm" style={styles.direction}>Previous</SansSerifText>
              <SansSerifText size="base" fontWeight="medium" style={styles.label} numberOfLines={1}>
                {previous.label}
              </SansSerifText>
            </View>
          </Pressable>
        </Link>
      ) : (
        <View style={styles.link} />
      )}
      {next ? (
        <Link href={next.href as never} replace asChild>
          <Pressable
            onPressIn={blurActiveElementOnWeb}
            accessibilityRole="link"
            accessibilityLabel={`Next: ${next.label}`}
            testID={testID ? `${testID}-next` : undefined}
            style={linkPressableStyle(styles.link, styles.linkNext)}
          >
            <View style={[styles.text, styles.textNext]}>
              <SansSerifText size="sm" style={styles.direction}>Next</SansSerifText>
              <SansSerifText size="base" fontWeight="medium" style={styles.label} numberOfLines={1}>
                {next.label}
              </SansSerifText>
            </View>
            <Icon name="chevron-right" size={spacing.iconSm} color="mutedForeground" decorative />
          </Pressable>
        </Link>
      ) : (
        <View style={styles.link} />
      )}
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
    link: {
      flex: 1,
      minWidth: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      minHeight: spacing.touchTarget + spacing.sm,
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
