import React, { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { dismissKeyboard } from "@mrmeg/expo-ui/components/keyboardDismiss";
import { AuthTextField, type AuthTextFieldHandle } from "./AuthTextField";
import { AuthFormCard } from "./AuthFormCard";
import { AuthLinks, AuthPrompt, AuthSocialButtons, AuthSubmitButton, AuthTextLink } from "./AuthFormParts";
import { validateEmail, validatePassword } from "./validators";

const MIN_PASSWORD_LENGTH = 6;

export interface SignInFormProps {
  onSignIn?: (data: { email: string; password: string }) => void | Promise<void>;
  /**
   * Passwordless path: continue with the address entered above. AuthScreen
   * creates the account when none exists and otherwise sends a sign-in code.
   * Providing it makes the form lead with the code layout and hide the password
   * field behind a "use password instead" toggle; without it the form is
   * password-only, which is what the showcase and template blocks render.
   */
  onEmailCodeSignIn?: (data: { email: string }) => void | Promise<void>;
  onForgotPassword?: () => void;
  onSignUp?: () => void;
  onSocialSignIn?: (provider: "google" | "apple" | "github") => void;
  loading?: boolean;
  error?: string;
  socialProviders?: ("google" | "apple" | "github")[];
  title?: string;
  description?: string;
  /** Logo element above the title */
  logo?: React.ReactNode;
  /** Set to true when form is embedded in a parent scroll view */
  embedded?: boolean;
}

export function SignInForm({
  onSignIn,
  onEmailCodeSignIn,
  onForgotPassword,
  onSignUp,
  onSocialSignIn,
  loading = false,
  error,
  socialProviders = ["google", "apple"],
  title,
  description,
  logo,
  embedded = false,
}: SignInFormProps) {
  const { t } = useTranslation();

  const emailRef = useRef<AuthTextFieldHandle>(null);
  const passwordRef = useRef<AuthTextFieldHandle>(null);

  /**
   * Which credential the form is collecting. Email-code is the default when the
   * caller supports it — the code path needs no password rules and works for
   * users who never set one — and the toggle below switches to the password
   * field without leaving the screen.
   */
  const [usePassword, setUsePassword] = useState(!onEmailCodeSignIn);

  const emailValidator = useCallback((value: string) => validateEmail(value, t), [t]);
  const passwordValidator = useCallback(
    (value: string) => validatePassword(value, t, MIN_PASSWORD_LENGTH),
    [t],
  );

  const handleSubmit = useCallback(async () => {
    // Buttons keep the keyboard open (see keyboardDismiss.ts); submit hides it.
    dismissKeyboard();
    const isEmailValid = emailRef.current?.validate() ?? false;
    const isPasswordValid = passwordRef.current?.validate() ?? false;
    if (isEmailValid && isPasswordValid) {
      const email = emailRef.current?.getValue() ?? "";
      const password = passwordRef.current?.getValue() ?? "";
      await onSignIn?.({ email, password });
    }
  }, [onSignIn]);

  const handleEmailCodeSubmit = useCallback(async () => {
    // Buttons keep the keyboard open (see keyboardDismiss.ts); submit hides it.
    dismissKeyboard();
    if (emailRef.current?.validate()) {
      await onEmailCodeSignIn?.({ email: emailRef.current.getValue() });
    }
  }, [onEmailCodeSignIn]);

  const showPasswordField = usePassword || !onEmailCodeSignIn;

  return (
    <AuthFormCard
      embedded={embedded}
      error={error}
      logo={logo}
      title={title ?? t("auth.signInTitle")}
      description={
        description ??
        (showPasswordField ? t("auth.signInDescription") : t("auth.signInWithCodeDescription"))
      }
      footer={
        // In code mode the button already creates accounts; the sign-up screen
        // stays reachable through "Use password instead".
        onSignUp && showPasswordField && (
          <AuthPrompt
            question={t("auth.noAccount")}
            action={t("auth.signUp")}
            onPress={onSignUp}
            disabled={loading}
          />
        )
      }
    >
      <AuthTextField
        ref={emailRef}
        testID="sign-in-email-input"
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
        returnKeyType={showPasswordField ? "next" : "go"}
        blurOnSubmit={!showPasswordField}
        onSubmitEditing={
          showPasswordField ? () => passwordRef.current?.focus() : handleEmailCodeSubmit
        }
      />

      {showPasswordField && (
        <AuthTextField
          ref={passwordRef}
          testID="sign-in-password-input"
          label={t("auth.password")}
          placeholder={t("auth.passwordPlaceholder")}
          validateValue={passwordValidator}
          secureTextEntry
          showSecureEntryToggle
          autoCapitalize="none"
          autoComplete="password"
          editable={!loading}
          required
          requiredHint={t("common.required")}
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
        />
      )}

      {showPasswordField ? (
        <AuthSubmitButton testID="sign-in-submit-button" onPress={handleSubmit} loading={loading}>
          {t("auth.signIn")}
        </AuthSubmitButton>
      ) : (
        <AuthSubmitButton testID="sign-in-email-code-button" onPress={handleEmailCodeSubmit} loading={loading}>
          {t("auth.continueWithEmail")}
        </AuthSubmitButton>
      )}

      {(onEmailCodeSignIn || onForgotPassword) && (
        <AuthLinks>
          {onEmailCodeSignIn && (
            <AuthTextLink
              testID={usePassword ? "sign-in-use-code-button" : "sign-in-use-password-button"}
              onPress={() => setUsePassword((current) => !current)}
              disabled={loading}
            >
              {usePassword ? t("auth.useEmailCodeInstead") : t("auth.usePasswordInstead")}
            </AuthTextLink>
          )}
          {showPasswordField && onForgotPassword && (
            <AuthTextLink onPress={onForgotPassword} disabled={loading}>
              {t("auth.forgotPassword")}
            </AuthTextLink>
          )}
        </AuthLinks>
      )}

      <AuthSocialButtons
        providers={socialProviders}
        onPress={onSocialSignIn}
        disabled={loading}
        testIDPrefix="sign-in-social"
      />
    </AuthFormCard>
  );
}
