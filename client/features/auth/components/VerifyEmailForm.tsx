import React, { useCallback, useRef, useState, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { dismissKeyboard } from "@mrmeg/expo-ui/components/keyboardDismiss";
import { AuthCodeField, type AuthCodeFieldHandle } from "./AuthCodeField";
import { AuthFormCard } from "./AuthFormCard";
import { AuthLinks, AuthSubmitButton, AuthTextLink } from "./AuthFormParts";
import { authFormStyles } from "./authFormStyles";

export interface VerifyEmailFormProps {
  email: string;
  onVerify?: (code: string) => void | Promise<void>;
  /** False when no code was asked for, so there is nothing to wait for before the next try. */
  onResendCode?: () => void | Promise<void | boolean>;
  onBack?: () => void;
  onChangeEmail?: () => void;
  loading?: boolean;
  resending?: boolean;
  error?: string;
  codeLength?: number;
  /** Change it to empty the code field and focus it: the code in it was refused or replaced. */
  codeRound?: number;
  title?: string;
  description?: string;
  /**
   * Submit-button copy. Defaults to "verify email"; the sign-in code flow
   * passes "sign in", since the code *is* the credential there.
   */
  submitLabel?: string;
  resendCooldown?: number;
  /** Logo element above the title */
  logo?: React.ReactNode;
  /** Set to true when form is embedded in a parent scroll view */
  embedded?: boolean;
}

export function VerifyEmailForm({
  email,
  onVerify,
  onResendCode,
  onBack,
  onChangeEmail,
  loading = false,
  resending = false,
  error,
  codeLength = 6,
  codeRound,
  // No default: `title` must stay undefined so the i18n fallback below applies.
  title,
  description,
  submitLabel,
  resendCooldown = 60,
  logo,
  embedded = false,
}: VerifyEmailFormProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  // A new code replaces the one a digit typed now would complete.
  const busy = loading || resending;
  const codeRef = useRef<AuthCodeFieldHandle>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown((prev) => prev - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cooldown]);

  const handleSubmit = useCallback(async () => {
    // Buttons keep the keyboard open (see keyboardDismiss.ts); submit hides it.
    dismissKeyboard();
    if (codeRef.current?.validate()) {
      const code = codeRef.current.getValue();
      await onVerify?.(code);
    }
  }, [onVerify]);

  const handleResend = async () => {
    if (cooldown > 0) return;
    if ((await onResendCode?.()) === false) return;
    setCooldown(resendCooldown);
  };

  return (
    <AuthFormCard
      embedded={embedded}
      error={error}
      logo={logo}
      title={title ?? t("auth.verifyEmailTitle")}
      description={description ?? t("auth.verifyEmailDescription", { email })}
    >
      {/* The last digit sends it: the code has nothing after it to fill in. */}
      <AuthCodeField
        key={codeRound}
        ref={codeRef}
        testID="verify-email-code-input"
        label={t("auth.verificationCode")}
        length={codeLength}
        onComplete={handleSubmit}
        onSubmitEditing={handleSubmit}
        returnKeyType="go"
        disabled={busy}
      />

      <AuthSubmitButton testID="verify-email-submit-button" onPress={handleSubmit} loading={loading} disabled={resending}>
        {submitLabel ?? t("auth.verifyEmailButton")}
      </AuthSubmitButton>

      <AuthLinks>
        {cooldown > 0 ? (
          <View style={styles.cooldown}>
            <SansSerifText size="base" style={authFormStyles(theme).mutedText}>
              {t("auth.resendIn", { count: cooldown })}
            </SansSerifText>
          </View>
        ) : (
          <AuthTextLink onPress={handleResend} disabled={busy}>
            {resending ? t("auth.sending") : t("auth.resendCodeLink")}
          </AuthTextLink>
        )}
        {onChangeEmail && (
          <AuthTextLink onPress={onChangeEmail} disabled={busy}>{t("auth.useDifferentEmail")}</AuthTextLink>
        )}
        {onBack && (
          <AuthTextLink onPress={onBack} disabled={busy}>{t("auth.backToSignIn")}</AuthTextLink>
        )}
      </AuthLinks>
    </AuthFormCard>
  );
}

const styles = StyleSheet.create({
  // As tall as the link it stands in for, so the row stays where it is.
  cooldown: {
    minHeight: spacing.touchTarget,
    justifyContent: "center",
  },
});
