import React, { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { dismissKeyboard } from "@mrmeg/expo-ui/components/keyboardDismiss";
import { AuthTextField, type AuthTextFieldHandle } from "./AuthTextField";
import { AuthFormCard } from "./AuthFormCard";
import { AuthLinks, AuthSubmitButton, AuthTextLink } from "./AuthFormParts";
import { authFormStyles } from "./authFormStyles";
import { validateEmail } from "./validators";

export interface ForgotPasswordFormProps {
  onSubmit?: (email: string) => void | Promise<void>;
  onBack?: () => void;
  loading?: boolean;
  error?: string;
  success?: boolean;
  title?: string;
  description?: string;
  /** Logo element above the title */
  logo?: React.ReactNode;
  /** Set to true when form is embedded in a parent scroll view */
  embedded?: boolean;
}

export function ForgotPasswordForm({
  onSubmit,
  onBack,
  loading = false,
  error,
  success = false,
  title,
  description,
  logo,
  embedded = false,
}: ForgotPasswordFormProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  const emailRef = useRef<AuthTextFieldHandle>(null);
  const [submittedEmail, setSubmittedEmail] = useState("");

  const emailValidator = useCallback((value: string) => validateEmail(value, t), [t]);

  const handleSubmit = useCallback(async () => {
    // Buttons keep the keyboard open (see keyboardDismiss.ts); submit hides it.
    dismissKeyboard();
    if (emailRef.current?.validate()) {
      const email = emailRef.current.getValue();
      setSubmittedEmail(email);
      await onSubmit?.(email);
    }
  }, [onSubmit]);

  if (success) {
    return (
      // A step of its own, so its title takes the focus (`AuthStepMovedContext`).
      <AuthFormCard
        key="done"
        embedded={embedded}
        logo={logo}
        title={t("auth.checkYourEmail")}
        description={t("auth.resetCodeSentDescription", { email: submittedEmail })}
      >
        <SansSerifText size="base" style={authFormStyles(theme).mutedText}>
          {t("auth.didntReceiveEmail")}
        </SansSerifText>

        <AuthSubmitButton onPress={onBack}>{t("auth.backToSignIn")}</AuthSubmitButton>
      </AuthFormCard>
    );
  }

  return (
    <AuthFormCard
      embedded={embedded}
      error={error}
      logo={logo}
      title={title ?? t("auth.forgotPasswordTitle")}
      description={description ?? t("auth.forgotPasswordDescription")}
    >
      <AuthTextField
        ref={emailRef}
        testID="forgot-password-email-input"
        label={t("auth.email")}
        placeholder={t("auth.emailPlaceholder")}
        validateValue={emailValidator}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        editable={!loading}
        required
        requiredHint={t("common.required")}
        returnKeyType="go"
        onSubmitEditing={handleSubmit}
      />

      <AuthSubmitButton testID="forgot-password-submit-button" onPress={handleSubmit} loading={loading}>
        {t("auth.sendResetCode")}
      </AuthSubmitButton>

      {onBack && (
        <AuthLinks>
          <AuthTextLink onPress={onBack} disabled={loading}>{t("auth.backToSignIn")}</AuthTextLink>
        </AuthLinks>
      )}
    </AuthFormCard>
  );
}
