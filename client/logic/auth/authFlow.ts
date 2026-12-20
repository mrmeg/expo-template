/**
 * Framework-free state shapes, constants, and error mapping for the
 * email/password/OTP/social authentication flow shared by Expo, NitroUI, and Web.
 */

export type AuthView =
  | "sign-in"
  | "sign-up"
  | "forgot-password"
  | "verify-email"
  | "confirm-sign-in-code"
  | "reset-password";

export type PostVerifyDestination = "sign-in" | "forgot-password";

/** The view a verify-email flow started from, which "Wrong email? Change it" returns to. */
export type VerifyOrigin = "sign-in" | "sign-up";

/** A message for the form: a translation key, and the provider's own words when it gave some. */
export interface FlowError {
  key: string;
  detail?: string;
}

/** Cognito's email sign-in code (USER_AUTH + EMAIL_OTP) is 8 digits; sign-up and reset codes are 6. */
export const EMAIL_OTP_CODE_LENGTH = 8;
export const CONFIRMATION_CODE_LENGTH = 6;

/** Password minimums: sign-in accepts any existing password of 6+, new passwords require 8+. */
export const SIGN_IN_PASSWORD_MIN = 6;
export const NEW_PASSWORD_MIN = 8;

export interface AuthFlowState {
  view: AuthView;
  loading: boolean;
  error: FlowError | null;
  pendingEmail: string;
  pendingPassword: string;
  /**
   * The account being confirmed was created without a password, so there is no
   * password screen to fall back to once verification finishes: an email code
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
}

export function createInitialAuthFlowState(initialView: AuthView): AuthFlowState {
  return {
    view: initialView,
    loading: false,
    error: null,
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

export function authErrorKey(name: string): string {
  return `web.auth.errors.${name}`;
}

/** Default English copy for every `web.auth.errors.*` key, used when a host has no web namespace. */
export const DEFAULT_AUTH_FLOW_MESSAGES: Readonly<Record<string, string>> = {
  "web.auth.errors.incorrectCredentials": "Incorrect email or password.",
  "web.auth.errors.userNotFound": "No account found with this email.",
  "web.auth.errors.signInFailed": "Failed to sign in. Please try again.",
  "web.auth.errors.limitExceeded": "Too many attempts. Please try again later.",
  "web.auth.errors.codesUnavailable": "Email codes are not available here.",
  "web.auth.errors.codeRequestFailed": "Failed to send a sign-in code. Please try again.",
  "web.auth.errors.signInCodeMismatch": "Invalid sign-in code. Please try again.",
  "web.auth.errors.signInCodeExpired": "That code has expired. Request a new one.",
  "web.auth.errors.signInCodeFailed": "Sign-in failed. Request a new code and try again.",
  "web.auth.errors.resendFailed": "Failed to resend code. Please try again.",
  "web.auth.errors.userExists": "An account with this email already exists.",
  "web.auth.errors.invalidPassword": "Password does not meet requirements.",
  "web.auth.errors.signUpFailed": "Failed to create account. Please try again.",
  "web.auth.errors.verifyNoEmail": "Email not found. Please sign up again.",
  "web.auth.errors.verifyCodeMismatch": "Invalid verification code. Please try again.",
  "web.auth.errors.verifyCodeExpired": "Verification code has expired. Please request a new one.",
  "web.auth.errors.verifyFailed": "Verification failed. Please try again.",
  "web.auth.errors.resetCodeFailed": "Failed to send reset code. Please try again.",
  "web.auth.errors.resetNoEmail": "Email not found. Please start the password reset process again.",
  "web.auth.errors.resetCodeMismatch": "Invalid code. Please check your email and try again.",
  "web.auth.errors.resetCodeExpired": "Code has expired. Please request a new password reset.",
  "web.auth.errors.resetFailed": "Failed to reset password. Please try again.",
};

export function errorMessageOf(error: unknown): string | undefined {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error && typeof (error as { message: unknown }).message === "string"
        ? (error as { message: string }).message
        : undefined;
  return message === undefined || message === "" ? undefined : message;
}

/** Copy for a failed sign-in code request, shared by every path that asks for one. */
export function mapSignInCodeRequestError(code: string, detail?: string): FlowError {
  if (code === "userNotFound") return { key: authErrorKey("userNotFound") };
  if (code === "limitExceeded") return { key: authErrorKey("limitExceeded") };
  if (code === "unsupported") return { key: authErrorKey("codesUnavailable"), detail };
  return { key: authErrorKey("codeRequestFailed"), detail };
}

/**
 * Turns a `FlowError` into display text. Prefers the provider's own `detail`
 * when present; otherwise resolves `error.key` via `resolveKey` (or falls back
 * to `DEFAULT_AUTH_FLOW_MESSAGES`).
 */
export function formatAuthFlowError(
  error: FlowError | null | undefined,
  resolveKey?: (key: string) => string,
): string {
  if (!error) return "";
  if (error.detail) return error.detail;
  if (resolveKey) return resolveKey(error.key);
  return DEFAULT_AUTH_FLOW_MESSAGES[error.key] ?? error.key;
}

/** Resolves `web.auth.errors.*` to default English and delegates other keys (like `auth.*`) to `t`. */
export function resolveDefaultAuthFlowKey(
  key: string,
  t?: (key: string) => string,
): string {
  const builtin = DEFAULT_AUTH_FLOW_MESSAGES[key];
  if (builtin !== undefined) return builtin;
  return t ? t(key) : key;
}
