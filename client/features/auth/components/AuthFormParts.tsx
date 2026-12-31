import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { AuthLink } from "./AuthLink";
import { authFormStyles } from "./authFormStyles";
import { getSocialLabel } from "./validators";

/** A form's fields and buttons are all this tall, so they sit on one grid. */
export const AUTH_CONTROL_HEIGHT = 48;

/** The form's one main button. Its words say what happens next: "Email me a code", not "Continue". */
export function AuthSubmitButton({
  onPress,
  loading,
  disabled,
  testID,
  children,
}: {
  onPress?: () => void;
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
  children: string;
}) {
  return (
    <Button preset="default" size="lg" testID={testID} onPress={onPress} loading={loading} disabled={loading || disabled} fullWidth style={styles.control}>
      <SansSerifBoldText>{children}</SansSerifBoldText>
    </Button>
  );
}

/** The other ways on, under the button: one row where they fit, under each other where they do not. */
export function AuthLinks({ children }: { children: ReactNode }) {
  return <View style={styles.links}>{children}</View>;
}

/** One of `AuthLinks`. */
export function AuthTextLink({
  onPress,
  disabled,
  testID,
  children,
}: {
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
  children: string;
}) {
  const { theme } = useTheme();
  return (
    <AuthLink onPress={onPress} disabled={disabled} testID={testID}>
      <SansSerifText size="base" fontWeight="medium" selectable={false} style={authFormStyles(theme).linkText}>
        {children}
      </SansSerifText>
    </AuthLink>
  );
}

/** "Don't have an account? Sign up", a form's footer. */
export function AuthPrompt({
  question,
  action,
  onPress,
  disabled,
}: {
  question: string;
  action: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <>
      <SansSerifText size="base" style={authFormStyles(theme).mutedText}>
        {question}{" "}
      </SansSerifText>
      <AuthTextLink onPress={onPress} disabled={disabled}>{action}</AuthTextLink>
    </>
  );
}

type SocialProvider = "google" | "apple" | "github";

/** "or", then a button per provider. Nothing without one. */
export function AuthSocialButtons({
  providers,
  onPress,
  disabled,
  testIDPrefix,
}: {
  providers: SocialProvider[];
  onPress?: (provider: SocialProvider) => void;
  disabled?: boolean;
  testIDPrefix?: string;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const shared = authFormStyles(theme);
  if (providers.length === 0) return null;
  return (
    <>
      <View style={shared.separatorRow}>
        <View style={shared.separatorLine} />
        <SansSerifText size="base" style={shared.mutedText}>{t("auth.or")}</SansSerifText>
        <View style={shared.separatorLine} />
      </View>
      <View style={shared.socialButtons}>
        {providers.map((provider) => (
          <Button
            key={provider}
            testID={testIDPrefix ? `${testIDPrefix}-${provider}-button` : undefined}
            preset="outline"
            size="lg"
            onPress={() => onPress?.(provider)}
            disabled={disabled}
            fullWidth
            style={styles.control}
          >
            <SansSerifText>{getSocialLabel(provider, t)}</SansSerifText>
          </Button>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  control: {
    // eslint-disable-next-line expo-ui/no-restyle -- the kit's tallest button is 40; a form's one main action is as tall as its fields
    minHeight: AUTH_CONTROL_HEIGHT,
  },
  links: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: spacing.lg,
  },
});
