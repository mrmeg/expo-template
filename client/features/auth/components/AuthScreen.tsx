import React from "react";
import { View, StyleSheet, Platform, type ViewStyle } from "react-native";
import { useTranslation } from "react-i18next";
import { Image } from "expo-image";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { SignInForm } from "./SignInForm";
import { SignUpForm } from "./SignUpForm";
import { ForgotPasswordForm } from "./ForgotPasswordForm";
import { VerifyEmailForm } from "./VerifyEmailForm";
import { ResetPasswordForm } from "./ResetPasswordForm";
import { DismissKeyboard } from "@mrmeg/expo-ui/components/DismissKeyboard";
import { SerifText } from "@mrmeg/expo-ui/components/StyledText";
import {
  EMAIL_OTP_CODE_LENGTH,
  useAuthFlow,
  type AuthView,
  type PostVerifyDestination,
} from "../hooks/useAuthFlow";
import type { SocialAuthProviderName } from "../provider";
import { formatAuthFlowError, resolveDefaultAuthFlowKey } from "@/client/logic/auth/authFlow";
import { useTheme, useTreatment, useWindowInsets, withAlpha } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { useScreenChrome } from "@mrmeg/expo-ui/state";
import { spacing } from "@mrmeg/expo-ui/constants";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { ScreenGlow } from "@/client/components/ScreenGlow";
import { useNativeHeaderScrollContext } from "@/client/lib/navigation/nativeHeaderScroll";
import { getAppName } from "@/client/lib/identity";

interface AuthScreenProps {
  /** Initial view to show */
  initialView?: AuthView;
  /** Callback when authentication succeeds */
  onAuthenticated?: () => void;
}

export function AuthScreen({
  initialView = "sign-in",
  onAuthenticated,
}: AuthScreenProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const appName = getAppName();
  const flow = useAuthFlow({ initialView, onAuthenticated });
  const { state, socialProviders } = flow;
  const error = formatAuthFlowError(state.error, (key) => resolveDefaultAuthFlowKey(key, t));

  const handleSignUp = (data: { name: string; email: string; password: string }) =>
    flow.signUp({ email: data.email, password: data.password });

  const handlePasswordlessSignUp = (data: { name: string; email: string }) =>
    flow.passwordlessSignUp({ email: data.email });

  return (
    <AuthScreenFrame styles={styles} theme={theme} appName={appName}>
      <AuthViewFields
        view={state.view}
        loading={state.loading}
        error={error}
        pendingEmail={state.pendingEmail}
        forgotPasswordSuccess={state.forgotPasswordSuccess}
        resetPasswordSuccess={state.resetPasswordSuccess}
        resending={state.resending}
        postVerifyDestination={state.postVerifyDestination}
        socialPending={state.socialPending}
        socialProviders={socialProviders}
        onSignIn={flow.signIn}
        onEmailCodeSignIn={flow.continueWithEmail}
        onConfirmSignInCode={flow.confirmSignInCode}
        onResendSignInCode={flow.resendSignInCode}
        onSocialSignIn={(provider) => flow.socialSignIn(provider as SocialAuthProviderName)}
        onSignUp={handleSignUp}
        onPasswordlessSignUp={handlePasswordlessSignUp}
        onVerify={flow.verify}
        onResendCode={flow.resendCode}
        onForgotPassword={flow.forgotPassword}
        onResetPassword={flow.resetPassword}
        goToSignIn={flow.goToSignIn}
        goToSignUp={flow.goToSignUp}
        goToForgotPassword={flow.goToForgotPassword}
        goToChangeEmail={flow.goToChangeEmail}
      />
    </AuthScreenFrame>
  );
}

type AuthScreenStyles = ReturnType<typeof createStyles>;

function AuthScreenFrame({
  styles,
  theme,
  appName,
  children,
}: {
  styles: AuthScreenStyles;
  theme: Theme;
  appName: string;
  children: React.ReactNode;
}) {
  const glassChrome = useTreatment("chrome") === "glass";
  // Under the app's transparent header (the Profile tab, the auth demo) the
  // header's full height, status bar included, clears the top; without one
  // the safe area does. The content centres in what is left and scrolls when
  // it does not fit, so at a large text size it starts below the header
  // instead of under it.
  const { headerInset } = useScreenChrome();
  // On a tab (the Profile tab) the native tab bar overlays the bottom of the
  // screen, so the scroll area stops above it and the last row clears it.
  // Anywhere else the scroll view runs to the bottom of the screen and pads its
  // content by the home-indicator inset: a form taller than the screen then
  // scrolls under the indicator, where a bottom edge on the frame would cut it
  // off above it.
  const { isTabRoute } = useNativeHeaderScrollContext();
  const insets = useWindowInsets();
  const edges: Edge[] = [];
  if (headerInset <= 0) edges.push("top");
  if (isTabRoute) edges.push("bottom");
  // The app root does not avoid the keyboard, so DismissKeyboard wraps its own
  // keyboard-avoiding view here: its scroll view shrinks to the space above the
  // keyboard, which keeps the focused field in view.
  return (
    <SafeAreaView
      style={[styles.container, headerInset > 0 ? { paddingTop: headerInset } : null]}
      edges={edges}
    >
      <ScreenGlow />
      <DismissKeyboard
        style={styles.content}
        contentContainerStyle={isTabRoute ? undefined : { paddingBottom: insets.bottom }}
      >
        <View style={styles.logoContainer}>
          <View
            style={[
              styles.logoFrame,
              glassChrome
                ? ({ boxShadow: `0px 14px 110px -18px ${withAlpha(theme.colors.accent, 0.16)}` } as ViewStyle)
                : null,
            ]}
          >
            <Image
              source={require("@/assets/images/icon.png")}
              // Decorative: the app's name is the text below it.
              alt=""
              accessible={false}
              style={styles.logo}
              contentFit="contain"
            />
          </View>
          <SerifText size="xl" style={{ color: theme.colors.link }}>
            {appName}
          </SerifText>
        </View>

        {children}
      </DismissKeyboard>
      {isTabRoute ? <View style={styles.tabBarSpace} /> : null}
    </SafeAreaView>
  );
}

function AuthViewFields({
  view,
  loading,
  error,
  pendingEmail,
  forgotPasswordSuccess,
  resetPasswordSuccess,
  resending,
  postVerifyDestination,
  socialPending,
  socialProviders,
  onSignIn,
  onEmailCodeSignIn,
  onConfirmSignInCode,
  onResendSignInCode,
  onSocialSignIn,
  onSignUp,
  onPasswordlessSignUp,
  onVerify,
  onResendCode,
  onForgotPassword,
  onResetPassword,
  goToSignIn,
  goToSignUp,
  goToForgotPassword,
  goToChangeEmail,
}: {
  view: AuthView;
  loading: boolean;
  error: string;
  pendingEmail: string;
  forgotPasswordSuccess: boolean;
  resetPasswordSuccess: boolean;
  resending: boolean;
  postVerifyDestination: PostVerifyDestination;
  socialPending: boolean;
  socialProviders: SocialAuthProviderName[];
  onSignIn: (data: { email: string; password: string }) => Promise<void>;
  onEmailCodeSignIn: (data: { email: string }) => Promise<void>;
  onConfirmSignInCode: (code: string) => Promise<void>;
  onResendSignInCode: () => Promise<void>;
  onSocialSignIn: (provider: "google" | "apple" | "github") => Promise<void>;
  onSignUp: (data: { name: string; email: string; password: string }) => Promise<void>;
  onPasswordlessSignUp: (data: { name: string; email: string }) => Promise<void>;
  onVerify: (code: string) => Promise<void>;
  onResendCode: () => Promise<void>;
  onForgotPassword: (email: string) => Promise<void>;
  onResetPassword: (data: { code: string; newPassword: string }) => Promise<void>;
  goToSignIn: () => void;
  goToSignUp: () => void;
  goToForgotPassword: () => void;
  goToChangeEmail: () => void;
}) {
  const { t } = useTranslation();
  // A redirect that already left the app must not look interactive, so the
  // forms take the same disabled/spinner treatment as an in-flight request.
  const busy = loading || socialPending;

  return (
    <>
      {view === "sign-in" && (
        <SignInForm
          onSignIn={onSignIn}
          onEmailCodeSignIn={onEmailCodeSignIn}
          onForgotPassword={goToForgotPassword}
          onSignUp={goToSignUp}
          onSocialSignIn={onSocialSignIn}
          loading={busy}
          error={error}
          description={socialPending ? t("auth.socialSignInPending") : undefined}
          socialProviders={socialProviders}
          embedded
        />
      )}

      {view === "sign-up" && (
        <SignUpForm
          onSignUp={onSignUp}
          onPasswordlessSignUp={onPasswordlessSignUp}
          onSignIn={goToSignIn}
          onSocialSignUp={onSocialSignIn}
          loading={busy}
          error={error}
          description={socialPending ? t("auth.socialSignInPending") : undefined}
          socialProviders={socialProviders}
          requireName={false}
          embedded
        />
      )}

      {view === "confirm-sign-in-code" && (
        <VerifyEmailForm
          email={pendingEmail}
          codeLength={EMAIL_OTP_CODE_LENGTH}
          onVerify={onConfirmSignInCode}
          onResendCode={onResendSignInCode}
          onBack={goToSignIn}
          loading={loading}
          resending={resending}
          error={error}
          title={t("auth.checkEmailForCode")}
          description={t("auth.checkEmailForCodeDescription", { email: pendingEmail })}
          submitLabel={t("auth.signInWithCodeButton")}
          embedded
        />
      )}

      {view === "verify-email" && (
        <VerifyEmailForm
          email={pendingEmail}
          onVerify={onVerify}
          onResendCode={onResendCode}
          onBack={
            postVerifyDestination === "forgot-password"
              ? goToForgotPassword
              : goToSignIn
          }
          onChangeEmail={
            postVerifyDestination === "forgot-password"
              ? undefined
              : goToChangeEmail
          }
          loading={loading}
          resending={resending}
          error={error}
          title={
            postVerifyDestination === "forgot-password"
              ? "Verify your email first"
              : undefined
          }
          description={
            postVerifyDestination === "forgot-password"
              ? "Your email needs to be verified before you can reset your password. We've sent a verification code."
              : undefined
          }
          embedded
        />
      )}

      {view === "forgot-password" && (
        <ForgotPasswordForm
          onSubmit={onForgotPassword}
          onBack={goToSignIn}
          loading={loading}
          error={error}
          success={forgotPasswordSuccess}
          embedded
        />
      )}

      {view === "reset-password" && (
        <ResetPasswordForm
          onSubmit={onResetPassword}
          onBack={goToSignIn}
          loading={loading}
          error={error}
          success={resetPasswordSuccess}
          description={`Enter the code sent to ${pendingEmail} and choose a new password.`}
          embedded
        />
      )}
    </>
  );
}

/**
 * The native tab bar's height above the bottom inset (`UITabBar`, Material's
 * bottom navigation; web has none). The same platform values as the
 * navigation feature's `NATIVE_TAB_BAR_HEIGHT`, which auth may not import.
 */
const TAB_BAR_HEIGHT = Platform.select({ ios: 49, android: 56, default: 0 });

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    content: {
      flex: 1,
    },
    tabBarSpace: {
      height: TAB_BAR_HEIGHT,
    },
    logoContainer: {
      alignItems: "center",
      paddingTop: spacing.xl,
      marginBottom: spacing.sm,
    },
    logoFrame: {
      borderRadius: spacing.radiusLg,
      marginBottom: spacing.sm,
    },
    logo: {
      width: 72,
      height: 72,
      borderRadius: spacing.radiusLg,
    },
  });

const themedStyles = createThemedStyles(createStyles);
