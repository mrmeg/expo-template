import React, { useEffect, useMemo, useState } from "react";
import { View, StyleSheet, Platform } from "react-native";
import { useTranslation } from "react-i18next";
import { useIsFocused } from "expo-router";
// eslint-disable-next-line expo-ui/no-raw-primitives -- DismissKeyboard inside owns the scrolling and the bottom inset, so `Screen` would add a second scroller
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { AuthStepMovedContext, AuthTitleLevelContext } from "./AuthFormCard";
import { SignInForm } from "./SignInForm";
import { SignUpForm } from "./SignUpForm";
import { ForgotPasswordForm } from "./ForgotPasswordForm";
import { VerifyEmailForm } from "./VerifyEmailForm";

// Cognito's email one-time sign-in code (USER_AUTH + EMAIL_OTP) is 8 digits; the
// sign-up / password-reset confirmation codes keep VerifyEmailForm's 6-digit default.
const EMAIL_OTP_CODE_LENGTH = 8;
import { ResetPasswordForm } from "./ResetPasswordForm";
import { DismissKeyboard } from "@mrmeg/expo-ui/components/DismissKeyboard";
import { useAuth } from "../hooks/useAuth";
import {
  getAuthProvider,
  getSocialAuthProviders,
  isAuthError,
  type AuthErrorCode,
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
import { SignInLockup, SignInPanel } from "../signInFace";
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
  /** The person has been on another step (`AuthStepMovedContext`). */
  moved: boolean;
  /**
   * Counts the codes that are no use any more: refused, or replaced by a new one.
   * The code field starts empty for each, since a code typed or pasted after the
   * old digits would be cut back to them.
   */
  codeRound: number;
};

function createInitialAuthScreenState(initialView: AuthView, error: string): AuthScreenState {
  return {
    view: initialView,
    loading: false,
    error,
    pendingEmail: "",
    pendingPassword: "",
    passwordlessSignUp: false,
    forgotPasswordSuccess: false,
    resetPasswordSuccess: false,
    resending: false,
    postVerifyDestination: "sign-in",
    verifyOrigin: "sign-up",
    socialPending: false,
    moved: false,
    codeRound: 0,
  };
}

interface AuthScreenProps {
  /** Initial view to show */
  initialView?: AuthView;
  /** Callback when authentication succeeds */
  onAuthenticated?: () => void;
  /** The form title's heading level on web: 2 under a page that shows its own title. @default 1 */
  titleLevel?: 1 | 2;
  /** The first step's heading, when a screen asked for the sign-in ("Sign in to see your tasks"). */
  signInTitle?: string;
  /**
   * The forms alone, for a dialog or a sheet that brings the scrolling, the safe
   * area and the logo (`SignInPrompt`). It has no panel: the page that asked is
   * still in view behind it.
   */
  inline?: boolean;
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

/**
 * The provider errors with words of our own, in every form. Not
 * `incorrectCredentials`: Cognito answers it to codes, resets and resends too, and
 * only the password form has a password to be wrong.
 */
const ERROR_KEYS: Partial<Record<AuthErrorCode, string>> = {
  codeExpired: "errors.codeExpired",
  codeMismatch: "errors.codeMismatch",
  invalidPassword: "errors.invalidPassword",
  limitExceeded: "errors.tooManyAttempts",
  sessionUnread: "errors.sessionUnread",
  userExists: "errors.userExists",
  userNotFound: "errors.userNotFound",
};

/** What to say about a failed request: our words, else the provider's, else `fallback`. */
function describeError(err: any, t: (key: string) => string, fallback: string): string {
  if (isAuthError(err) && err.code === "incorrectCredentials") return t(fallback);
  const key = isAuthError(err) ? ERROR_KEYS[err.code] : undefined;
  return key ? t(key) : err?.message || t(fallback);
}

/** The provider looked at the code and refused it; a request that never arrived leaves it good. */
function isCodeRefused(err: unknown): boolean {
  return isAuthError(err) && ["codeMismatch", "codeExpired", "incorrectCredentials"].includes(err.code);
}

/** The store's error in our words. The rest of what it can hold is a provider's. */
function storeErrorText(error: string | null, t: (key: string) => string): string {
  return error?.startsWith("errors.") ? t(error) : "";
}

/**
 * One request at a time, decided at the tap rather than at the next render: the
 * return key, the last digit and the button all submit, and a new code replaces
 * the challenge that a code on its way would be checked against.
 */
function createLock() {
  let taken = false;
  return <Args extends unknown[]>(run: (...args: Args) => Promise<void>) =>
    async (...args: Args): Promise<void> => {
      if (taken) return;
      taken = true;
      try {
        await run(...args);
      } finally {
        taken = false;
      }
    };
}

export function AuthScreen({
  initialView = "sign-in",
  onAuthenticated,
  titleLevel = 1,
  signInTitle,
  inline = false,
}: AuthScreenProps) {
  const { t } = useTranslation();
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

  /**
   * Clerk's client has no email codes (`unsupported`), so its forms ask for a
   * password and do not offer one.
   */
  const emailCodes = getAuthProvider() !== "clerk";

  const [authScreenState, setAuthScreenState] = useState<AuthScreenState>(() =>
    // Why the person is back here: the session ran out, or a redirect came back without one.
    createInitialAuthScreenState(initialView, storeErrorText(useAuthStore.getState().error, t))
  );
  const [oneAtATime] = useState(createLock);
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
    codeRound,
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
    setAuthScreenState((current) => ({
      ...current,
      ...changes,
      moved: current.moved || (changes.view !== undefined && changes.view !== current.view),
    }));
  };

  /** Empty the code field and put the person back in it (`codeRound`). */
  const startCodeOver = () =>
    setAuthScreenState((current) => ({ ...current, codeRound: current.codeRound + 1 }));

  /**
   * A redirect sign-in that fails after leaving the app comes back as a
   * `signInFailed` provider event, not as a rejected promise, and the store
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
            ? { ...current, socialPending: false, error: storeErrorText(storeError, t) || storeError }
            : current,
        );
      }),
    [t],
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

      // The way out it names has to be on the form.
      const wrongPassword = emailCodes ? "errors.incorrectCredentials" : "errors.incorrectCredentialsNoCode";
      update({
        error: code === "incorrectCredentials" ? t(wrongPassword) : describeError(err, t, "errors.signInFailed"),
      });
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
      update({ error: describeError(err, t, "errors.sendCodeFailed") });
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
        update({ error: describeError(err, t, "errors.sendCodeFailed") });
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
      update({ error: describeError(err, t, "errors.sendCodeFailed") });
    }
  };

  // Email-code (passwordless) sign-in — submit the code
  const handleConfirmSignInCode = async (code: string) => {
    update({ loading: true, error: "" });

    try {
      await confirmSignInCode({ code });
      onAuthenticated?.();
    } catch (err: any) {
      // Amplify keeps the pending challenge in memory only: after a reload
      // there is nothing to confirm, and a new code is the way out. Cognito's
      // answer to a challenge that ran out is `incorrectCredentials`.
      const ranOut = isAuthError(err) && err.code === "incorrectCredentials";
      update({ error: ranOut ? t("errors.codeExpired") : describeError(err, t, "errors.confirmCodeFailed") });
      if (isCodeRefused(err)) startCodeOver();
    } finally {
      update({ loading: false });
    }
  };

  const handleResendSignInCode = async (): Promise<boolean> => {
    if (!pendingEmail) return false;

    update({ resending: true, error: "" });

    try {
      const result = await signInWithEmailCode({ email: pendingEmail });
      if (result.status === "complete") onAuthenticated?.();
      else startCodeOver();
      return true;
    } catch (err: any) {
      update({ error: describeError(err, t, "errors.sendCodeFailed") });
      return false;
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
    // A second failure says the same as the first, and only a change is heard above.
    useAuthStore.getState().setError(null);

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
      // `unsupported` keeps the provider's message: it is how a pool that has no
      // non-password first factor rejects a passwordless sign-up, it names the
      // requirement, and the form still offers "Add a password".
      update({ error: describeError(err, t, "errors.signUpFailed") });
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
      update({ error: t("errors.startOver") });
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
          // In, though not read yet: the sign-in view would ask for a password that was accepted.
          if (isAuthError(signInErr) && signInErr.code === "sessionUnread") throw signInErr;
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
      update({ error: describeError(err, t, "errors.confirmCodeFailed") });
      if (isCodeRefused(err)) startCodeOver();
    } finally {
      update({ loading: false });
    }
  };

  const handleResendCode = async (): Promise<boolean> => {
    if (!pendingEmail) return false;

    update({ resending: true, error: "" });

    try {
      await resendCode(pendingEmail);
      startCodeOver();
      return true;
    } catch (err: any) {
      update({ error: describeError(err, t, "errors.sendCodeFailed") });
      return false;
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
      } else {
        update({ error: describeError(err, t, "errors.sendCodeFailed") });
      }
    } finally {
      update({ loading: false });
    }
  };

  // Reset Password
  const handleResetPassword = async ({ code, newPassword }: { code: string; newPassword: string }) => {
    if (!pendingEmail) {
      update({ error: t("errors.startOver") });
      return;
    }

    update({ loading: true, error: "" });

    try {
      await resetPassword({ email: pendingEmail, code, newPassword });
      update({ resetPasswordSuccess: true });
    } catch (err: any) {
      update({ error: describeError(err, t, "errors.resetFailed") });
      if (isCodeRefused(err)) startCodeOver();
    } finally {
      update({ loading: false });
    }
  };

  /** Resolves to whether a code was sent: a tap the lock left out, or a failure, starts no wait for the next. */
  const resend = (ask: () => Promise<boolean>) => async () => {
    let sent = false;
    await oneAtATime(async () => {
      sent = await ask();
    })();
    return sent;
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

  const forms = (
    <AuthViewFields
      view={view}
      signInTitle={signInTitle}
      loading={loading}
      error={error}
      pendingEmail={pendingEmail}
      forgotPasswordSuccess={forgotPasswordSuccess}
      resetPasswordSuccess={resetPasswordSuccess}
      resending={resending}
      codeRound={codeRound}
      postVerifyDestination={postVerifyDestination}
      socialPending={socialPending}
      socialProviders={socialProviders}
      onSignIn={oneAtATime(handleSignIn)}
      onEmailCodeSignIn={emailCodes ? oneAtATime(handleContinueWithEmail) : undefined}
      onConfirmSignInCode={oneAtATime(handleConfirmSignInCode)}
      onResendSignInCode={resend(handleResendSignInCode)}
      onSocialSignIn={oneAtATime(handleSocialSignIn)}
      onSignUp={oneAtATime(handleSignUp)}
      onPasswordlessSignUp={emailCodes ? oneAtATime(handlePasswordlessSignUp) : undefined}
      onVerify={oneAtATime(handleVerify)}
      onResendCode={resend(handleResendCode)}
      onForgotPassword={oneAtATime(handleForgotPassword)}
      onResetPassword={oneAtATime(handleResetPassword)}
      goToSignIn={goToSignIn}
      goToSignUp={goToSignUp}
      goToForgotPassword={goToForgotPassword}
      goToChangeEmail={goToChangeEmail}
    />
  );

  const steps = <AuthStepMovedContext value={authScreenState.moved}>{forms}</AuthStepMovedContext>;

  if (inline) {
    return <AuthTitleLevelContext value={titleLevel}>{steps}</AuthTitleLevelContext>;
  }
  return <AuthScreenFrame titleLevel={titleLevel}>{steps}</AuthScreenFrame>;
}

function AuthScreenFrame({ titleLevel, children }: { titleLevel: 1 | 2; children: React.ReactNode }) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  // Screens under the top one stay in the document on web, and only the top
  // one's title is the page's `<h1>`.
  const focused = useIsFocused();
  // Under the app's transparent header (the Profile tab, the auth demo) the
  // header's full height, status bar included, clears the top; without one
  // the safe area does. The content starts there and scrolls when it does not
  // fit.
  const { headerInset } = useScreenChrome();
  // The scroll view runs to the bottom of the screen, under the home indicator and
  // on a tab (the Profile tab) under the native tab bar, which overlays the screen.
  // The padding brings the last row clear of both; a frame that stopped above them
  // would cut the panel off in mid-air.
  const { isTabRoute } = useNativeHeaderScrollContext();
  const insets = useWindowInsets();
  const edges: Edge[] = [];
  if (headerInset <= 0) edges.push("top");
  const paddingBottom = insets.bottom + (isTabRoute ? TAB_BAR_HEIGHT : 0);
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
        contentContainerStyle={[styles.scroll, { paddingBottom }]}
      >
        <View style={styles.halves}>
          <View style={styles.half}>
            {/* On web the shell around the page already names the app. */}
            {Platform.OS === "web" ? null : (
              <View style={styles.lockup}>
                <SignInLockup />
              </View>
            )}
            <AuthTitleLevelContext value={focused ? titleLevel : 2}>{children}</AuthTitleLevelContext>
          </View>
          {SignInPanel ? (
            <View style={[styles.half, styles.panel]} testID="auth-panel">
              <SignInPanel />
            </View>
          ) : null}
        </View>
      </DismissKeyboard>
    </SafeAreaView>
  );
}

function AuthViewFields({
  view,
  signInTitle,
  loading,
  error,
  pendingEmail,
  forgotPasswordSuccess,
  resetPasswordSuccess,
  resending,
  codeRound,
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
  signInTitle?: string;
  loading: boolean;
  error: string;
  pendingEmail: string;
  forgotPasswordSuccess: boolean;
  resetPasswordSuccess: boolean;
  resending: boolean;
  codeRound: number;
  postVerifyDestination: PostVerifyDestination;
  socialPending: boolean;
  socialProviders: SocialAuthProviderName[];
  onSignIn: (data: { email: string; password: string }) => Promise<void>;
  onEmailCodeSignIn?: (data: { email: string }) => Promise<void>;
  onConfirmSignInCode: (code: string) => Promise<void>;
  onResendSignInCode: () => Promise<boolean>;
  onSocialSignIn: (provider: "google" | "apple" | "github") => Promise<void>;
  onSignUp: (data: { name: string; email: string; password: string }) => Promise<void>;
  onPasswordlessSignUp?: (data: { name: string; email: string }) => Promise<void>;
  onVerify: (code: string) => Promise<void>;
  onResendCode: () => Promise<boolean>;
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
          title={signInTitle}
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
          codeRound={codeRound}
          onVerify={onConfirmSignInCode}
          onResendCode={onResendSignInCode}
          onChangeEmail={goToSignIn}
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
          codeRound={codeRound}
          onVerify={onVerify}
          onResendCode={onResendCode}
          onChangeEmail={
            postVerifyDestination === "forgot-password"
              ? goToForgotPassword
              : goToChangeEmail
          }
          loading={loading}
          resending={resending}
          error={error}
          title={
            postVerifyDestination === "forgot-password"
              ? t("auth.verifyEmailFirstTitle")
              : undefined
          }
          description={
            postVerifyDestination === "forgot-password"
              ? t("auth.verifyEmailFirstDescription", { email: pendingEmail })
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
          codeRound={codeRound}
          onSubmit={onResetPassword}
          onBack={goToSignIn}
          loading={loading}
          error={error}
          success={resetPasswordSuccess}
          description={t("auth.resetCodeSentTo", { email: pendingEmail })}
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
    // The form first, so its field is near the top of a phone; what an account is
    // for beside it where both fit, under it where they do not. Both start at the
    // top: centred, the form would jump each time a step is taller or shorter.
    halves: {
      width: "100%",
      maxWidth: 960,
      alignSelf: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      alignItems: "flex-start",
      paddingTop: spacing.lg,
      columnGap: spacing.xl,
      rowGap: spacing.xl,
    },
    half: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 320,
      maxWidth: FORM_COLUMN,
    },
    lockup: {
      paddingHorizontal: spacing.screenPadding,
      paddingBottom: spacing.lg,
    },
    panel: {
      paddingHorizontal: spacing.screenPadding,
      paddingBottom: spacing.xl,
    },
  });

const themedStyles = createThemedStyles(createStyles);
