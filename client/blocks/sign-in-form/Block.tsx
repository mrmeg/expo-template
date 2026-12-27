import React, { ReactNode, useState } from "react";
import { View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Label } from "@mrmeg/expo-ui/components/Label";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { Separator } from "@mrmeg/expo-ui/components/Separator";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SignInFormSocialProvider {
  /** Stable key, also passed back to `onSocialPress`. */
  id: string;
  /** Button label, e.g. "Continue with Apple". */
  label: string;
}

export interface SignInFormBlockProps {
  /**
   * One real piece of the product beside or above the form: what is behind the
   * sign-in. A form on its own is the same in every app, so it is required.
   */
  visual: ReactNode;
  /** Form heading. */
  title?: string;
  /** Supporting copy below the heading. None by default: the heading says it. */
  description?: string;
  /** Submit button label. */
  submitLabel?: string;
  /** Called with the current field values when the submit button is pressed. */
  onSubmit?: (values: { email: string; password: string }) => void;
  /** Social buttons below the separator, for the providers you really offer. None by default. */
  socialProviders?: SignInFormSocialProvider[];
  /** Called with the provider id when a social button is pressed. */
  onSocialPress?: (providerId: string) => void;
  /** Container style override. */
  style?: StyleProp<ViewStyle>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * SignInFormBlock
 *
 * The credential-form *section*: `Label` + `TextInput` pairs, a submit
 * `Button`, a `Separator` divider, and one outline button per social provider,
 * laid flat on the container's gutter, under one real piece of the product or
 * beside it where both fit. Deliberately presentational — it owns only the two field
 * values and hands them to `onSubmit`.
 *
 * For a production sign-in with validation, i18n, error states, and keyboard
 * handling, use `client/features/auth/components/SignInForm`; this block is
 * the layout you copy when you need the shape without the auth feature.
 *
 * @example
 * ```tsx
 * <SignInFormBlock
 *   visual={<LanesToday />}
 *   title="Sign in to book a lane"
 *   onSubmit={({ email, password }) => signIn(email, password)}
 *   onSocialPress={(id) => startOAuth(id)}
 * />
 * ```
 */
export function SignInFormBlock({
  visual,
  title = "Sign in",
  description,
  submitLabel = "Sign in",
  onSubmit,
  socialProviders = [],
  onSocialPress,
  style: styleOverride,
}: SignInFormBlockProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <View style={[styles.container, styleOverride]}>
      <View style={styles.half} testID="block-sign-in-visual">
        {visual}
      </View>
      <View style={[styles.half, styles.form]}>
        <View style={styles.heading}>
          <SansSerifBoldText size="lg">
            {title}
          </SansSerifBoldText>
          {!!description && (
            <SansSerifText size="sm" style={styles.description}>
              {description}
            </SansSerifText>
          )}
        </View>

        {/*
          Label/input association takes TWO distinct ids: `nativeID` is the
          label's own id, `htmlFor` is the input's. Reusing one value for both
          renders duplicate ids on web and associates nothing.
        */}
        <View style={styles.field}>
          <Label nativeID="block-sign-in-email-label" htmlFor="block-sign-in-email">
            Email
          </Label>
          <TextInput
            nativeID="block-sign-in-email"
            testID="block-sign-in-email"
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
          />
        </View>

        <View style={styles.field}>
          <Label nativeID="block-sign-in-password-label" htmlFor="block-sign-in-password">
            Password
          </Label>
          <TextInput
            nativeID="block-sign-in-password"
            testID="block-sign-in-password"
            placeholder="••••••••"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            showSecureEntryToggle
            autoCapitalize="none"
            autoComplete="password"
          />
        </View>

        <Button fullWidth onPress={() => onSubmit?.({ email, password })} text={submitLabel} />

        {socialProviders.length > 0 && (
          <>
            <Separator margin={spacing.xs} />
            <View style={styles.social}>
              {socialProviders.map((provider) => (
                <Button
                  key={provider.id}
                  preset="outline"
                  fullWidth
                  onPress={() => onSocialPress?.(provider.id)}
                  text={provider.label}
                />
              ))}
            </View>
          </>
        )}
      </View>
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
      backgroundColor: theme.colors.background,
      paddingHorizontal: spacing.screenPadding,
      paddingVertical: spacing.xl,
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: spacing.xxl,
      rowGap: spacing.xl,
      width: "100%",
      maxWidth: 960,
      alignSelf: "center",
    },
    // Side by side where both fit, one above the other where they do not.
    half: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 280,
    },
    form: {
      gap: spacing.md,
    },
    heading: {
      gap: spacing.xxs,
    },
    description: {
      color: theme.colors.mutedForeground,
    },
    field: {
      gap: spacing.xs,
    },
    social: {
      gap: spacing.sm,
    },
  });

const themedStyles = createThemedStyles(createStyles);
