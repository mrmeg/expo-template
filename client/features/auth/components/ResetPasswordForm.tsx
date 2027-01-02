import React, { useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { dismissKeyboard } from "@mrmeg/expo-ui/components/keyboardDismiss";
import { AuthTextField, type AuthTextFieldHandle } from "./AuthTextField";
import { AuthFormCard } from "./AuthFormCard";
import { AuthCodeField, type AuthCodeFieldHandle } from "./AuthCodeField";
import { AuthLinks, AuthSubmitButton, AuthTextLink } from "./AuthFormParts";
import { authFormStyles } from "./authFormStyles";
import { validateConfirmPassword, validatePassword } from "./validators";

export interface ResetPasswordFormProps {
  onSubmit?: (params: { code: string; newPassword: string }) => void | Promise<void>;
  onBack?: () => void;
  loading?: boolean;
  error?: string;
  success?: boolean;
  title?: string;
  description?: string;
  minPasswordLength?: number;
  codeLength?: number;
  /** Change it to empty the code field and focus it: the code in it was refused or replaced. */
  codeRound?: number;
  /** Logo element above the title */
  logo?: React.ReactNode;
  /** Set to true when form is embedded in a parent scroll view */
  embedded?: boolean;
}

export function ResetPasswordForm({
  onSubmit,
  onBack,
  loading = false,
  error,
  success = false,
  title,
  description,
  minPasswordLength = 8,
  codeLength = 6,
  codeRound,
  logo,
  embedded = false,
}: ResetPasswordFormProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  const codeRef = useRef<AuthCodeFieldHandle>(null);
  const passwordRef = useRef<AuthTextFieldHandle>(null);
  const confirmPasswordRef = useRef<AuthTextFieldHandle>(null);

  const passwordValidator = useCallback(
    (value: string) => validatePassword(value, t, minPasswordLength),
    [minPasswordLength, t],
  );
  const confirmPasswordValidator = useCallback(
    (value: string) => validateConfirmPassword(value, t, passwordRef.current?.getValue()),
    [t],
  );

  const handleSubmit = useCallback(async () => {
    // Buttons keep the keyboard open (see keyboardDismiss.ts); submit hides it.
    dismissKeyboard();
    const isCodeValid = codeRef.current?.validate() ?? false;
    const isPasswordValid = passwordRef.current?.validate() ?? false;
    const isConfirmPasswordValid = confirmPasswordRef.current?.validate() ?? false;
    if (isCodeValid && isPasswordValid && isConfirmPasswordValid) {
      const code = codeRef.current?.getValue() ?? "";
      const password = passwordRef.current?.getValue() ?? "";
      await onSubmit?.({ code, newPassword: password });
    }
  }, [onSubmit]);

  if (success) {
    return (
      // A step of its own, so its title takes the focus (`AuthStepMovedContext`).
      <AuthFormCard
        key="done"
        embedded={embedded}
        logo={logo}
        title={t("auth.passwordResetSuccess")}
        description={t("auth.passwordResetSuccessDescription")}
      >
        <AuthSubmitButton onPress={onBack}>{t("auth.signIn")}</AuthSubmitButton>
      </AuthFormCard>
    );
  }

  return (
    <AuthFormCard
      embedded={embedded}
      error={error}
      logo={logo}
      title={title ?? t("auth.resetYourPassword")}
      description={description ?? t("auth.resetYourPasswordDescription")}
    >
      <AuthCodeField
        key={codeRound}
        ref={codeRef}
        testID="reset-password-code-input"
        label={t("auth.verificationCode")}
        length={codeLength}
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        disabled={loading}
      />

      <AuthTextField
        ref={passwordRef}
        testID="reset-password-password-input"
        label={t("auth.newPassword")}
        placeholder={t("auth.newPasswordPlaceholder")}
        validateValue={passwordValidator}
        onValueChange={() => {
          if (confirmPasswordRef.current?.getValue() && confirmPasswordRef.current.hasError()) {
            confirmPasswordRef.current.validate();
          }
        }}
        secureTextEntry
        showSecureEntryToggle
        autoCapitalize="none"
        autoComplete="new-password"
        editable={!loading}
        required
        requiredHint={t("common.required")}
        returnKeyType="next"
        blurOnSubmit={false}
        onSubmitEditing={() => confirmPasswordRef.current?.focus()}
      />

      <AuthTextField
        ref={confirmPasswordRef}
        testID="reset-password-confirm-password-input"
        label={t("auth.confirmNewPassword")}
        placeholder={t("auth.confirmNewPasswordPlaceholder")}
        validateValue={confirmPasswordValidator}
        secureTextEntry
        showSecureEntryToggle
        autoCapitalize="none"
        autoComplete="new-password"
        editable={!loading}
        required
        requiredHint={t("common.required")}
        returnKeyType="go"
        onSubmitEditing={handleSubmit}
      />

      <SansSerifText size="base" style={authFormStyles(theme).mutedText}>
        {t("auth.passwordMinLength", { count: minPasswordLength })}
      </SansSerifText>

      <AuthSubmitButton testID="reset-password-submit-button" onPress={handleSubmit} loading={loading}>
        {t("auth.resetPasswordButton")}
      </AuthSubmitButton>

      {onBack && (
        <AuthLinks>
          <AuthTextLink onPress={onBack} disabled={loading}>{t("auth.backToSignIn")}</AuthTextLink>
        </AuthLinks>
      )}
    </AuthFormCard>
  );
}
