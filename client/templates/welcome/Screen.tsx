import React, { ReactNode } from "react";
import {
  View,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText, StyledText } from "@mrmeg/expo-ui/components/StyledText";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Separator } from "@mrmeg/expo-ui/components/Separator";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WelcomeAction {
  label: string;
  onPress: () => void;
}

export interface WelcomeSocialProvider {
  /** Names the provider: "Continue with Google". */
  label: string;
  /**
   * The provider's own mark, drawn before the label. Leave it out rather than
   * stand a generic glyph (a globe, a code bracket) in for a brand.
   */
  mark?: ReactNode;
  onPress: () => void;
}

export interface WelcomeScreenProps {
  /**
   * One real piece of the product: today's list, a photo of the place, the
   * thing it makes. Not a logo, an icon or a drawing of an idea. Without it
   * this screen could belong to any app, so it is required.
   */
  visual: ReactNode;
  /** What the person gets, in the product's own words. "Welcome" says nothing. */
  title: string;
  subtitle?: string;
  primaryAction: WelcomeAction;
  secondaryAction?: WelcomeAction;
  socialProviders?: WelcomeSocialProvider[];
  footerText?: string;
  /** Safe-area edges this screen owns (see `Screen`). Defaults to top and bottom, for a headerless screen. */
  edges?: ScreenEdges;
  style?: StyleProp<ViewStyle>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * The product on top and the way in below it; side by side where both fit.
 * Plain flex wrap does that, so the server's HTML is right at any width.
 */
export function WelcomeScreen({
  visual,
  title,
  subtitle,
  primaryAction,
  secondaryAction,
  socialProviders,
  footerText,
  edges = ["top", "bottom"],
  style: styleOverride,
}: WelcomeScreenProps) {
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
      testID="welcome-screen"
    >
      <View style={styles.half} testID="welcome-visual">
        {visual}
      </View>

      <View style={[styles.half, styles.actions]}>
        <View style={styles.words}>
          <StyledText semantic="title">{title}</StyledText>
          {!!subtitle && <SansSerifText style={styles.subtitle}>{subtitle}</SansSerifText>}
        </View>

        {/* Social providers */}
        {socialProviders && socialProviders.length > 0 && (
          <>
            <View style={styles.socialContainer}>
              {socialProviders.map((provider) => (
                provider.mark ? (
                  <Button
                    key={provider.label}
                    preset="outline"
                    size="lg"
                    fullWidth
                    onPress={provider.onPress}
                    accessibilityLabel={provider.label}
                  >
                    <View style={styles.mark}>{provider.mark}</View>
                    <SansSerifText fontWeight="medium" style={{ color: theme.colors.foreground }}>
                      {provider.label}
                    </SansSerifText>
                  </Button>
                ) : (
                  <Button
                    key={provider.label}
                    preset="outline"
                    size="lg"
                    fullWidth
                    onPress={provider.onPress}
                    text={provider.label}
                  />
                )
              ))}
            </View>

            <View style={styles.separatorRow}>
              <Separator style={styles.separatorLine} margin={0} />
              <SansSerifText size="sm" style={styles.separatorText}>or</SansSerifText>
              <Separator style={styles.separatorLine} margin={0} />
            </View>
          </>
        )}

        {/* Primary CTA */}
        <Button
          preset="default"
          size="lg"
          fullWidth
          onPress={primaryAction.onPress}
          text={primaryAction.label}
        />

        {/* Secondary CTA */}
        {secondaryAction && (
          <Button
            preset="ghost"
            size="lg"
            fullWidth
            onPress={secondaryAction.onPress}
            text={secondaryAction.label}
          />
        )}

        {/* Footer text */}
        {footerText && (
          <SansSerifText size="xs" style={styles.footerText}>{footerText}</SansSerifText>
        )}
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // On a phone the two halves wrap onto two lines and take the top and the
    // bottom of the screen; on a wide window they share one line.
    content: {
      flexGrow: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      alignContent: "space-between",
      columnGap: spacing.xxl,
      rowGap: spacing.xl,
      width: "100%",
      maxWidth: 960,
      alignSelf: "center",
      paddingVertical: spacing.lg,
    },
    half: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 320,
    },
    words: {
      gap: spacing.xs,
      paddingBottom: spacing.sm,
    },
    subtitle: {
      color: theme.colors.mutedForeground,
    },
    actions: {
      gap: spacing.sm,
    },
    socialContainer: {
      gap: spacing.sm,
    },
    mark: {
      marginRight: spacing.sm,
    },
    separatorRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      paddingVertical: spacing.xs,
    },
    // Thickness comes from Separator's default `size="sm"` (1px).
    separatorLine: {
      flex: 1,
    },
    separatorText: {
      color: theme.colors.mutedForeground,
    },
    footerText: {
      color: theme.colors.mutedForeground,
      marginTop: spacing.sm,
    },
  });

const themedStyles = createThemedStyles(createStyles);
