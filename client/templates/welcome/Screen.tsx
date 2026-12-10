import React, { ReactNode, useState } from "react";
import {
  View,
  StyleSheet,
  Platform,
  StyleProp,
  ViewStyle,
} from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { SectionHeader } from "@mrmeg/expo-ui/components/SectionHeader";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Icon, type IconName } from "@mrmeg/expo-ui/components/Icon";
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
  title: string;
  subtitle?: string;
  logo?: ReactNode;
  logoIcon?: IconName;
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

export function WelcomeScreen({
  title,
  subtitle,
  logo,
  logoIcon,
  primaryAction,
  secondaryAction,
  socialProviders,
  footerText,
  edges = ["top", "bottom"],
  style: styleOverride,
}: WelcomeScreenProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  // The hero takes two thirds of the free height and centres in it. Its
  // content's own height is its floor, so when the screen is too short for
  // it (a large text size) the page scrolls instead of the heading being
  // pushed off the top.
  const [heroContentHeight, setHeroContentHeight] = useState(0);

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
      {/* Top spacer */}
      <View style={styles.spacer} />

      {/* Logo + Title */}
      <View style={[styles.hero, { minHeight: heroContentHeight }]}>
        <View
          style={styles.heroContent}
          onLayout={(event) => setHeroContentHeight(Math.ceil(event.nativeEvent.layout.height))}
        >
          {logo ? (
            <View>{logo}</View>
          ) : (
            logoIcon && (
              <View style={styles.logoContainer}>
                <Icon name={logoIcon} size={48} color={theme.colors.primaryForeground} decorative />
              </View>
            )
          )}

          <SectionHeader align="center" title={title} description={subtitle} />
        </View>
      </View>

      {/* Bottom actions */}
      <View style={styles.actions}>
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

/** The actions column's width on a wide window. */
const MAX_ACTIONS_WIDTH = 400;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      flexGrow: 1,
    },
    spacer: {
      flex: 1,
    },
    hero: {
      alignItems: "center",
      flex: 2,
      justifyContent: "center",
    },
    heroContent: {
      alignSelf: "stretch",
      alignItems: "center",
    },
    logoContainer: {
      width: 80,
      height: 80,
      borderRadius: spacing.radiusXl,
      // `primary`, not the accent: the white glyph needs a fill it reads on.
      backgroundColor: theme.colors.primary,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: spacing.lg,
    },
    // Capped and centred: full-width buttons on a desktop window are a
    // thousand pixels wide.
    actions: {
      alignSelf: "center",
      width: "100%",
      maxWidth: MAX_ACTIONS_WIDTH,
      gap: spacing.sm,
      paddingBottom: spacing.lg,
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
      textAlign: "center",
      marginTop: spacing.sm,
    },
  });

const themedStyles = createThemedStyles(createStyles);
