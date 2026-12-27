import React, { useEffect, useMemo, useState } from "react";
import { View, StyleSheet, Platform } from "react-native";
import { useTranslation } from "react-i18next";
import { useIsFocused } from "expo-router";
// eslint-disable-next-line expo-ui/no-raw-primitives -- DismissKeyboard inside owns the scrolling and the bottom inset, so `Screen` would add a second scroller
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { AuthTitleLevelContext } from "./AuthFormCard";
import { SignInForm } from "./SignInForm";
import { SignUpForm } from "./SignUpForm";
import { ForgotPasswordForm } from "./ForgotPasswordForm";
import { VerifyEmailForm } from "./VerifyEmailForm";

// Cognito's email one-time sign-in code (USER_AUTH + EMAIL_OTP) is 8 digits; the
// sign-up / password-reset confirmation codes keep VerifyEmailForm's 6-digit default.
const EMAIL_OTP_CODE_LENGTH = 8;
import { ResetPasswordForm } from "./ResetPasswordForm";
import { DismissKeyboard } from "@mrmeg/expo-ui/components/DismissKeyboard";
import { SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import { useAuth } from "../hooks/useAuth";
import {
  getSocialAuthProviders,
  isAuthError,
  type AuthFlowResult,
  type SocialAuthProviderName,
} from "../provider";
import { useAuthStore } from "../stores/authStore";
import { rememberSignedIn } from "../stores/sessionHint";
import { useTheme, useWindowInsets } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { useScreenChrome } from "@mrmeg/expo-ui/state";
import { spacing } from "@mrmeg/expo-ui/constants";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { ScreenGlow } from "@/client/components/ScreenGlow";
import { useNativeHeaderScrollContext } from "@/client/lib/navigation/nativeHeaderScroll";
import { getAppName } from "@/client/lib/identity";
import { logDev } from "@/client/lib/devtools";

type AuthView =
  | "sign-in"
  | "sign-up"
  | "forgot-password"
  | "verify-email"
  | "confirm-sign-in-code"
  | "reset-password";
type PostVerifyDestination = "sign-in" | "forgot-password";
/** The view a verify-email flow started from, which "Wrong email? Change it" returns to. */
type VerifyOrigin = "sign-in" | "sign-up";

type AuthScreenState = {
  view: AuthView;
  loading: boolean;
  error: string;
  pendingEmail: string;
  pendingPassword: string;
  /**
   * The account being confirmed was created without a password, so there is no
   * password screen to fall back to once verification finishes — an email code
   * is the only way in. Set by the passwordless sign-up path only.
   */
  passwordlessSignUp: boolean;
  forgotPasswordSuccess: boolean;
  resetPasswordSuccess: boolean;
  resending: boolean;
  postVerifyDestination: PostVerifyDestination;
  verifyOrigin: VerifyOrigin;
  /** A federated redirect is in flight; the session arrives asynchronously. */
  socialPending: boolean;
};

function createInitialAuthScreenState(initialView: AuthView): AuthScreenState {
  return {
    view: initialView,
    loading: false,
    error: "",
    pendingEmail: "",
    pendingPassword: "",
    passwordlessSignUp: false,
    forgotPasswordSuccess: false,
    resetPasswordSuccess: false,
    resending: false,
    postVerifyDestination: "sign-in",
    verifyOrigin: "sign-up",
    socialPending: false,
  };
}

interface AuthScreenProps {
  /** Initial view to show */
  initialView?: AuthView;
  /** Callback when authentication succeeds */
  onAuthenticated?: () => void;
  /** The form title's heading level on web: 2 under a page that shows its own title. @default 1 */
  titleLevel?: 1 | 2;
  /** One real piece of the product, above the form. `AuthGate` passes the app's (`client/features/app/firstRun.tsx`). */
  visual?: React.ReactNode;
}

async function resendVerificationCode(
  resendCode: ReturnType<typeof useAuth>["resendCode"],
  email: string
) {
  try {
    await resendCode(email);
  } catch (resendErr: any) {
    logDev("Resend verification code error:", resendErr.name, resendErr.message);
  }
}

/**
 * `AuthGate` can show this form before the session has been read. Someone who
 * turns out to be signed in must not start a sign-up or a new sign-in with it.
 */
async function isSignedInAfterAll(): Promise<boolean> {
  const { state, initialize } = useAuthStore.getState();
  if (state !== "loading") return false;
  await initialize();
  return useAuthStore.getState().state === "authenticated";
}

/** Copy for a failed sign-in code request, shared by every path that asks for one. */
function signInCodeRequestError(err: any): string {
  const code = isAuthError(err) ? err.code : "unknown";
  if (code === "userNotFound") return "No account found with this email.";
  if (code === "limitExceeded") return "Too many attempts. Please try again later.";
  if (code === "unsupported") return err.message || "Email codes are not available here.";
  return err.message || "Failed to send a sign-in code. Please try again.";
}

export function AuthScreen({
  initialView = "sign-in",
  onAuthenticated,
  titleLevel = 1,
  visual,
}: AuthScreenProps) {
  // Screens under the top one stay in the document on web, and only the top
  // one's title is the page's `<h1>`.
  const focused = useIsFocused();
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const appName = getAppName();
  const {
    signIn,
    signInWithEmailCode,
    confirmSignInCode,
    signInWithProvider,
    signUp,
    confirmSignUp,
    resendCode,
    forgotPassword,
    resetPassword,
  } = useAuth();

  /**
   * Env-derived and constant for the process, so it is resolved once: an empty
   * list hides the social buttons entirely (see `getSocialAuthProviders`).
   */
  const socialProviders = useMemo(() => getSocialAuthProviders(), []);

  const [authScreenState, setAuthScreenState] = useState<AuthScreenState>(() =>
    createInitialAuthScreenState(initialView)
  );
  const {
    view,
    loading,
    error,
    pendingEmail,
    pendingPassword,
    passwordlessSignUp,
    forgotPasswordSuccess,
    resetPasswordSuccess,
    resending,
    postVerifyDestination,
    verifyOrigin,
    socialPending,
  } = authScreenState;

  /**
   * Merge updater: every transition below moves several fields at once (view
   * plus the pending email/password it has to carry), so patches merge into the
   * latest state instead of replacing it.
   */
  const update = (changes: Partial<AuthScreenState>) => {
    setAuthScreenState((current) => ({ ...current, ...changes }));
  };

  /**
   * A redirect sign-in that fails after leaving the app comes back as a
   * `sessionExpired` provider event, not as a rejected promise, and the store
   * turns it into an error string — the only signal the screen gets. Adopt a
   * new store error as the form's error and stop the pending state; the
   * success case is handled by the store flipping to `authenticated`, which
   * unmounts this screen (see AuthGate). A store subscription rather than a
   * selector plus effect, so the update runs in the store callback instead of
   * as a synchronous setState in an effect body.
   */
  useEffect(
    () =>
      useAuthStore.subscribe((state, previous) => {
        const storeError = state.error;
        if (!storeError || storeError === previous.error) return;
        setAuthScreenState((current) =>
          current.socialPending
            ? { ...current, socialPending: false, error: storeError }
            : current,
        );
      }),
    [],
  );

  // Sign In
  const handleSignIn = async (data: { email: string; password: string }) => {
    update({ loading: true, error: "" });

    try {
      if (await isSignedInAfterAll()) return onAuthenticated?.();
      const result = await signIn(data);

      if (result.status === "complete") {
        onAuthenticated?.();
      } else if (result.status === "needsConfirmation") {
        update({
          pendingEmail: data.email,
          pendingPassword: data.password,
          postVerifyDestination: "sign-in",
          verifyOrigin: "sign-in",
        });
        await resendVerificationCode(resendCode, data.email);
        update({ view: "verify-email" });
      }
    } catch (err: any) {
      const code = isAuthError(err) ? err.code : "unknown";

      // Handle unverified user - resend code and redirect to verification screen
      if (code === "userNotConfirmed") {
        update({
          pendingEmail: data.email,
          pendingPassword: data.password,
          postVerifyDestination: "sign-in",
          verifyOrigin: "sign-in",
        });
        await resendVerificationCode(resendCode, data.email);
        update({ view: "verify-email" });
        return;
      }

      // Handle other common errors
      if (code === "incorrectCredentials") {
        update({ error: "Incorrect email or password." });
      } else if (code === "userNotFound") {
        update({ error: "No account found with this email." });
      } else {
        update({ error: err.message || "Failed to sign in. Please try again." });
      }
    } finally {
      update({ loading: false });
    }
  };

  /** Request a sign-in code for a known account and move to the code view; throws on failure. */
  const requestSignInCode = async (email: string) => {
    const result = await signInWithEmailCode({ email });

    if (result.status === "complete") {
      onAuthenticated?.();
      return;
    }
    update({ pendingEmail: email, view: "confirm-sign-in-code" });
  };

  // Email-code (passwordless) sign-in — request the code for a known account.
  // Used after confirming a passwordless sign-up and as the Continue fallback.
  const handleEmailCodeSignIn = async ({ email }: { email: string }) => {
    update({ loading: true, error: "" });

    try {
      await requestSignInCode(email);
    } catch (err: any) {
      update({ error: signInCodeRequestError(err) });
    } finally {
      update({ loading: false });
    }
  };

  /**
   * The sign-in screen's Continue: sign-up first, sign-in on `userExists`.
   * Cognito pools hide user existence, so a sign-in code request for an unknown
   * address "succeeds" without sending anything; a sign-up never does, and it
   * names a known address instead, which is when a sign-in code goes out.
   */
  const handleContinueWithEmail = async ({ email }: { email: string }) => {
    update({ loading: true, error: "", passwordlessSignUp: true, verifyOrigin: "sign-in" });

    try {
      if (await isSignedInAfterAll()) return onAuthenticated?.();
      const result = await signUp({ email });
      await finishSignUp(result, email, true);
    } catch (err: any) {
      const code = isAuthError(err) ? err.code : "unknown";
      if (code === "userExists") {
        await continueWithExistingAccount(email);
      } else if (code === "unsupported") {
        // Clerk and pools without EMAIL_OTP as a first factor cannot create a
        // passwordless account: request a sign-in code exactly as before.
        update({ passwordlessSignUp: false });
        await handleEmailCodeSignIn({ email });
      } else {
        update({ error: signInCodeRequestError(err) });
      }
    } finally {
      update({ loading: false });
    }
  };

  /**
   * Continue for an address that already has an account. An account that was
   * never confirmed cannot take a sign-in code, so its confirmation code is
   * resent; confirming it then requests the sign-in code (`passwordlessSignUp`).
   */
  const continueWithExistingAccount = async (email: string) => {
    try {
      await requestSignInCode(email);
    } catch (err: any) {
      if (isAuthError(err) && err.code === "userNotConfirmed") {
        update({
          pendingEmail: email,
          passwordlessSignUp: true,
          postVerifyDestination: "sign-in",
          verifyOrigin: "sign-in",
        });
        await resendVerificationCode(resendCode, email);
        update({ view: "verify-email" });
        return;
      }
      update({ error: signInCodeRequestError(err) });
    }
  };

  // Email-code (passwordless) sign-in — submit the code
  const handleConfirmSignInCode = async (code: string) => {
    update({ loading: true, error: "" });

    try {
      await confirmSignInCode({ code });
      onAuthenticated?.();
    } catch (err: any) {
      const errCode = isAuthError(err) ? err.code : "unknown";
      if (errCode === "codeMismatch") {
        update({ error: "Invalid sign-in code. Please try again." });
      } else if (errCode === "codeExpired") {
        update({ error: "That code has expired. Request a new one." });
      } else {
        // Amplify keeps the pending challenge in memory only: after a reload
        // there is nothing to confirm, and a new code is the way out.
        update({ error: err.message || "Sign-in failed. Request a new code and try again." });
      }
    } finally {
      update({ loading: false });
    }
  };

  const handleResendSignInCode = async () => {
    if (!pendingEmail) return;

    update({ resending: true, error: "" });

    try {
      await signInWithEmailCode({ email: pendingEmail });
    } catch (err: any) {
      update({ error: err.message || "Failed to resend code. Please try again." });
    } finally {
      update({ resending: false });
    }
  };

  // Social sign-in — hands off to the provider's hosted page and comes back
  // through the auth store, so there is nothing to await for the session here.
  const handleSocialSignIn = async (provider: "google" | "apple" | "github") => {
    if (!socialProviders.includes(provider as SocialAuthProviderName)) {
      update({ error: t("auth.socialSignInUnavailable") });
      return;
    }

    update({ socialPending: true, error: "" });

    try {
      if (await isSignedInAfterAll()) return onAuthenticated?.();
      rememberSignedIn(true);
      await signInWithProvider(provider as SocialAuthProviderName);
    } catch (err: any) {
      rememberSignedIn(false);
      update({
        socialPending: false,
        error: err.message || t("auth.socialSignInFailed"),
      });
    }
  };

  /**
   * Where a successful `signUp` leads, shared by the sign-up form and Continue.
   * `passwordless` accounts have no password view to land on, so they move on
   * to a sign-in code.
   */
  const finishSignUp = async (result: AuthFlowResult, email: string, passwordless: boolean) => {
    if (result.status === "complete") {
      // Clerk establishes a session on completed sign-up; Cognito may not
      // (auto-verified pools). handleSignUp already re-initialized the
      // store, so its state tells us which happened.
      if (useAuthStore.getState().state === "authenticated") {
        onAuthenticated?.();
      } else if (passwordless) {
        // Confirmed with no session and no password to offer: the emailed
        // sign-in code is the only way in.
        await handleEmailCodeSignIn({ email });
      } else {
        update({ view: "sign-in" });
      }
    } else if (result.status === "needsConfirmation") {
      update({
        pendingEmail: email,
        postVerifyDestination: "sign-in",
        view: "verify-email",
      });
    }
  };

  /**
   * Sign Up — password-optional. Omitting `password` creates a passwordless
   * account: the emailed code confirms it and email-code sign-in is how it gets
   * a session, so the flag rides along to `handleVerify`.
   */
  const submitSignUp = async (data: { email: string; password?: string }) => {
    const passwordless = data.password === undefined;
    update({
      loading: true,
      error: "",
      passwordlessSignUp: passwordless,
      verifyOrigin: "sign-up",
    });

    try {
      if (await isSignedInAfterAll()) return onAuthenticated?.();
      const result = await signUp({ email: data.email, password: data.password });
      await finishSignUp(result, data.email, passwordless);
    } catch (err: any) {
      const code = isAuthError(err) ? err.code : "unknown";
      if (code === "userExists") {
        update({ error: "An account with this email already exists." });
      } else if (code === "invalidPassword") {
        update({ error: "Password does not meet requirements." });
      } else {
        // Includes `unsupported`, which is how a pool that has no non-password
        // first factor rejects a passwordless sign-up; its message names the
        // requirement, and the form still offers "Add a password".
        update({ error: err.message || "Failed to create account. Please try again." });
      }
    } finally {
      update({ loading: false });
    }
  };

  const handleSignUp = (data: { name: string; email: string; password: string }) =>
    submitSignUp({ email: data.email, password: data.password });

  const handlePasswordlessSignUp = (data: { name: string; email: string }) =>
    submitSignUp({ email: data.email });

  // Verify Email
  const handleVerify = async (code: string) => {
    if (!pendingEmail) {
      update({ error: "Email not found. Please sign up again." });
      return;
    }

    update({ loading: true, error: "" });

    try {
      logDev("Verifying email:", pendingEmail);
      const result = await confirmSignUp({ email: pendingEmail, code });
      logDev("Verification result:", result);

      // Check if auto sign-in was successful (works for same-session verification)
      if (result.autoSignedIn) {
        logDev("Auto sign-in successful, calling onAuthenticated...");
        update({ pendingPassword: "" }); // Clear stored password
        onAuthenticated?.();
      } else if (pendingPassword) {
        // Auto sign-in failed but we have stored credentials from sign-in attempt
        // This happens when user tried to sign in while unverified, then verified
        logDev("Auto sign-in not available, signing in with stored credentials...");
        try {
          const signInResult = await signIn({ email: pendingEmail, password: pendingPassword });
          update({ pendingPassword: "" }); // Clear stored password
          if (signInResult.status === "complete") {
            logDev("Manual sign-in successful after verification");
            onAuthenticated?.();
          } else {
            update({ view: "sign-in" });
          }
        } catch (signInErr) {
          logDev("Sign-in after verification failed:", signInErr);
          update({ pendingPassword: "", view: "sign-in" }); // Clear stored password
        }
      } else if (passwordlessSignUp) {
        // The account has no password, so the sign-in view would be a dead end:
        // request a sign-in code for the address just confirmed and collect it in
        // the confirm-sign-in-code view. That handler owns loading and error from
        // here, hence the early return.
        logDev("Passwordless account confirmed; requesting a sign-in code...");
        await handleEmailCodeSignIn({ email: pendingEmail });
        return;
      } else if (postVerifyDestination === "forgot-password") {
        // Redirect based on how the user got to verification
        logDev("Verification complete, redirecting to forgot-password...");
        update({ forgotPasswordSuccess: false, view: "forgot-password" });
      } else {
        logDev("Auto sign-in not available, redirecting to sign-in...");
        update({ view: "sign-in" });
      }
      update({ error: "" });
    } catch (err: any) {
      logDev("Verification error:", err);
      const errCode = isAuthError(err) ? err.code : "unknown";
      if (errCode === "codeMismatch") {
        update({ error: "Invalid verification code. Please try again." });
      } else if (errCode === "codeExpired") {
        update({ error: "Verification code has expired. Please request a new one." });
      } else {
        update({ error: err.message || "Verification failed. Please try again." });
      }
    } finally {
      update({ loading: false });
    }
  };

  const handleResendCode = async () => {
    if (!pendingEmail) return;

    update({ resending: true, error: "" });

    try {
      await resendCode(pendingEmail);
    } catch (err: any) {
      update({ error: err.message || "Failed to resend code. Please try again." });
    } finally {
      update({ resending: false });
    }
  };

  // Forgot Password
  const handleForgotPassword = async (email: string) => {
    update({ loading: true, error: "" });

    try {
      const result = await forgotPassword(email);

      logDev("ForgotPassword result:", result.status);
      if (result.status === "codeSent") {
        update({ pendingEmail: email, view: "reset-password" });
      } else {
        logDev("ForgotPassword: no code expected, showing success screen");
        update({ pendingEmail: email, forgotPasswordSuccess: true });
      }
    } catch (err: any) {
      logDev("ForgotPassword error:", err.name, err.message);
      const code = isAuthError(err) ? err.code : "unknown";
      if (code === "userNotFound") {
        // Don't reveal if user exists
        update({ pendingEmail: email, forgotPasswordSuccess: true });
      } else if (code === "limitExceeded") {
        update({ error: "Too many attempts. Please try again later." });
      } else {
        update({ error: err.message || "Failed to send reset code. Please try again." });
      }
    } finally {
      update({ loading: false });
    }
  };

  // Reset Password
  const handleResetPassword = async ({ code, newPassword }: { code: string; newPassword: string }) => {
    if (!pendingEmail) {
      update({ error: "Email not found. Please start the password reset process again." });
      return;
    }

    update({ loading: true, error: "" });

    try {
      await resetPassword({ email: pendingEmail, code, newPassword });
      update({ resetPasswordSuccess: true });
    } catch (err: any) {
      const errCode = isAuthError(err) ? err.code : "unknown";
      if (errCode === "codeMismatch") {
        update({ error: "Invalid code. Please check your email and try again." });
      } else if (errCode === "codeExpired") {
        update({ error: "Code has expired. Please request a new password reset." });
      } else if (errCode === "invalidPassword") {
        update({ error: "Password does not meet requirements." });
      } else {
        update({ error: err.message || "Failed to reset password. Please try again." });
      }
    } finally {
      update({ loading: false });
    }
  };

  // Navigation helpers
  const goToSignIn = () =>
    update({
      error: "",
      pendingPassword: "",
      passwordlessSignUp: false,
      postVerifyDestination: "sign-in",
      forgotPasswordSuccess: false,
      resetPasswordSuccess: false,
      socialPending: false,
      view: "sign-in",
    });

  const goToSignUp = () =>
    update({
      error: "",
      pendingPassword: "",
      passwordlessSignUp: false,
      postVerifyDestination: "sign-in",
      view: "sign-up",
    });

  const goToForgotPassword = () =>
    update({
      error: "",
      pendingPassword: "",
      passwordlessSignUp: false,
      forgotPasswordSuccess: false,
      view: "forgot-password",
    });

  const goToChangeEmail = () =>
    update({
      error: "",
      pendingEmail: "",
      pendingPassword: "",
      passwordlessSignUp: false,
      postVerifyDestination: "sign-in",
      view: verifyOrigin,
    });

  return (
    <AuthScreenFrame styles={styles} appName={appName} visual={visual}>
      <AuthTitleLevelContext value={focused ? titleLevel : 2}>
        <AuthViewFields
          view={view}
          loading={loading}
          error={error}
          pendingEmail={pendingEmail}
          forgotPasswordSuccess={forgotPasswordSuccess}
          resetPasswordSuccess={resetPasswordSuccess}
          resending={resending}
          postVerifyDestination={postVerifyDestination}
          socialPending={socialPending}
          socialProviders={socialProviders}
          onSignIn={handleSignIn}
          onEmailCodeSignIn={handleContinueWithEmail}
          onConfirmSignInCode={handleConfirmSignInCode}
          onResendSignInCode={handleResendSignInCode}
          onSocialSignIn={handleSocialSignIn}
          onSignUp={handleSignUp}
          onPasswordlessSignUp={handlePasswordlessSignUp}
          onVerify={handleVerify}
          onResendCode={handleResendCode}
          onForgotPassword={handleForgotPassword}
          onResetPassword={handleResetPassword}
          goToSignIn={goToSignIn}
          goToSignUp={goToSignUp}
          goToForgotPassword={goToForgotPassword}
          goToChangeEmail={goToChangeEmail}
        />
      </AuthTitleLevelContext>
    </AuthScreenFrame>
  );
}

type AuthScreenStyles = ReturnType<typeof createStyles>;

function AuthScreenFrame({
  styles,
  appName,
  visual,
  children,
}: {
  styles: AuthScreenStyles;
  appName: string;
  visual?: React.ReactNode;
  children: React.ReactNode;
}) {
  // Under the app's transparent header (the Profile tab, the auth demo) the
  // header's full height, status bar included, clears the top; without one
  // the safe area does. The content starts there and scrolls when it does not
  // fit.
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
        contentContainerStyle={[styles.scroll, isTabRoute ? null : { paddingBottom: insets.bottom }]}
      >
        <View style={styles.halves}>
          <View style={styles.half}>
            {/* On web the shell around the page already names the app. */}
            {Platform.OS === "web" ? null : (
              <SansSerifBoldText style={styles.name}>{appName}</SansSerifBoldText>
            )}
            {children}
          </View>
          {visual ? (
            <View style={[styles.half, styles.visual]} testID="auth-visual">
              {visual}
            </View>
          ) : null}
        </View>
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

/** The forms' own column (`authFormStyles.formWrapper`), gutters included. */
const FORM_COLUMN = 400 + spacing.screenPadding * 2;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    content: {
      flex: 1,
    },
    scroll: {
      justifyContent: "flex-start",
    },
    tabBarSpace: {
      height: TAB_BAR_HEIGHT,
    },
    // The form first, so its field is near the top of a phone; the product beside
    // it where both fit, under it where they do not.
    halves: {
      width: "100%",
      maxWidth: 960,
      alignSelf: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      paddingTop: spacing.lg,
      rowGap: spacing.lg,
    },
    half: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 320,
      maxWidth: FORM_COLUMN,
    },
    name: {
      paddingHorizontal: spacing.screenPadding,
      paddingBottom: spacing.md,
    },
    visual: {
      paddingHorizontal: spacing.screenPadding,
      paddingBottom: spacing.lg,
    },
  });

const themedStyles = createThemedStyles(createStyles);
