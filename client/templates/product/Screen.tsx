import React, { ReactNode } from "react";
import { View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { SansSerifText, StyledText } from "@mrmeg/expo-ui/components/StyledText";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

export interface ProductFact {
  /** "Price", "Open", "Where". */
  label: string;
  /** The real answer: "£4.80 a swim". */
  value: string;
}

export interface ProductScreenProps {
  /** What it is, in the words a customer would use. */
  title: string;
  /** One or two sentences: who it is for and what it does. */
  summary: string;
  /**
   * The product itself, working or photographed: a live list, a real screen, a
   * picture of the thing. It is most of the page, so it is required.
   */
  product: ReactNode;
  action: { label: string; onPress: () => void };
  /** What people ask before they buy or sign up. Facts, not claims. */
  facts?: ProductFact[];
  /** Safe-area edges this screen owns (see `Screen`); default bottom only (under a Stack header). */
  edges?: ScreenEdges;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * One page that says what the product is and shows it. There is no slot for
 * a feature grid, quotes or a row of figures: a page made of those could be
 * selling anything.
 */
export function ProductScreen({
  title,
  summary,
  product,
  action,
  facts = [],
  edges = ["bottom"],
  style: styleOverride,
  testID = "product-screen",
}: ProductScreenProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  return (
    <Screen
      edges={edges}
      scroll
      scrollComponent={NativeHeaderScrollView}
      style={styleOverride}
      contentContainerStyle={styles.content}
      scrollProps={{ showsVerticalScrollIndicator: false }}
      testID={testID}
    >
      <View style={styles.top}>
        <View style={[styles.half, styles.words]}>
          <StyledText semantic="title">{title}</StyledText>
          <SansSerifText>{summary}</SansSerifText>
          <Button text={action.label} onPress={action.onPress} style={styles.action} />
        </View>
        <View style={styles.half} testID="product-itself">
          {product}
        </View>
      </View>

      {facts.length > 0 && (
        <View>
          {facts.map((fact, index) => (
            <View key={fact.label} style={[styles.fact, index > 0 && styles.factEdge]}>
              <SansSerifText style={styles.factLabel}>{fact.label}</SansSerifText>
              <SansSerifText style={styles.factValue}>{fact.value}</SansSerifText>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      width: "100%",
      maxWidth: 960,
      alignSelf: "center",
      paddingTop: spacing.lg,
      paddingBottom: spacing.xxl,
      gap: spacing.xl,
    },
    // Side by side where both halves fit, one above the other where they do not.
    top: {
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: spacing.xxl,
      rowGap: spacing.xl,
    },
    half: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 320,
    },
    words: {
      gap: spacing.sm,
    },
    action: {
      marginTop: spacing.sm,
    },
    fact: {
      flexDirection: "row",
      gap: spacing.md,
      paddingVertical: spacing.sm,
    },
    factEdge: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    factLabel: {
      width: 88,
      color: theme.colors.mutedForeground,
    },
    factValue: {
      flex: 1,
    },
  });

const themedStyles = createThemedStyles(createStyles);
