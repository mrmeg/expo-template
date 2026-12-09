import React from "react";
import { View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { BodyText, SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { SectionHeader } from "@mrmeg/expo-ui/components/SectionHeader";
import { Card } from "@mrmeg/expo-ui/components/Card";
import { Carousel } from "@mrmeg/expo-ui/components/Carousel";
import { Avatar } from "@mrmeg/expo-ui/components/Avatar";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A real quote, used with the person's permission. */
export interface Testimonial {
  quote: string;
  name: string;
  role?: string;
}

export interface TestimonialsScreenProps {
  title: string;
  description?: string;
  testimonials: Testimonial[];
  style?: StyleProp<ViewStyle>;
  /** Safe-area edges this screen owns (see `Screen`); default bottom only (under a Stack header). */
  edges?: ScreenEdges;
  testID?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * TestimonialsScreen
 *
 * `SectionHeader` followed by a horizontally scrollable, snap-to-card row of
 * testimonials: quote, then an initials avatar with the name and role.
 *
 * @example
 * ```tsx
 * <TestimonialsScreen
 *   title="What customers say"
 *   testimonials={[
 *     { quote: "A short quote.", name: "Sample quote", role: "A customer" },
 *   ]}
 * />
 * ```
 */
export function TestimonialsScreen({
  title,
  description,
  testimonials,
  style: styleOverride,
  edges = ["bottom"],
  testID = "testimonials-screen",
}: TestimonialsScreenProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  return (
    <Screen edges={edges} padded={false} style={styleOverride} contentContainerStyle={styles.content} testID={testID}>
      <SectionHeader title={title} description={description} style={styles.header} />

      {/*
        itemWidth 0.8 + the default gap reproduce the hand-rolled snap row this
        template used to own; Carousel adds the dot indicators. contentPadding
        matches the header's 16pt gutter so the first card lines up with the
        title instead of sitting on Carousel's wider default inset. `flex: 1` on
        the carousel and the cards keeps the old full-height, uniform cards —
        Carousel stretches each slide wrapper to the scroller height, so the
        card only fills it if it opts in.
      */}
      <Carousel
        itemWidth={0.8}
        contentPadding={spacing.screenPadding}
        style={styles.carousel}
        testID="testimonials-carousel"
      >
        {testimonials.map((testimonial) => (
          <Card key={testimonial.name + testimonial.quote} style={styles.card}>
            <BodyText style={styles.quote}>&ldquo;{testimonial.quote}&rdquo;</BodyText>

            <View style={styles.authorRow}>
              <Avatar name={testimonial.name} size={AVATAR_SIZE} />
              <View style={styles.authorInfo}>
                <SansSerifBoldText size="base">{testimonial.name}</SansSerifBoldText>
                {!!testimonial.role && (
                  <SansSerifText size="sm" style={styles.role}>{testimonial.role}</SansSerifText>
                )}
              </View>
            </View>
          </Card>
        ))}
      </Carousel>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const AVATAR_SIZE = 40;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    /** Vertical rhythm; Screen adds the safe-area insets and the background. */
    content: {
      paddingVertical: spacing.xl,
    },
    header: {
      paddingHorizontal: spacing.screenPadding,
      marginBottom: spacing.lg,
    },
    carousel: {
      flex: 1,
    },
    card: {
      flex: 1,
      padding: spacing.cardPadding,
      gap: spacing.md,
    },
    quote: {
      color: theme.colors.foreground,
    },
    authorRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
    },
    authorInfo: {
      flex: 1,
    },
    role: {
      color: theme.colors.textDim,
    },
  });

const themedStyles = createThemedStyles(createStyles);
