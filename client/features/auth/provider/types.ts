/**
 * Provider-agnostic auth client contract.
 *
 * Mirrors the server's pluggable `TokenVerifier` (server/api/shared/auth.ts):
 * screens, hooks, and the auth store only ever see this interface plus the
 * normalized result/error shapes below. Cognito- and Clerk-specific SDK
 * shapes (Amplify `nextStep` objects, Clerk `status` strings, error names)
 * stay inside the respective client implementations.
 */

import type { User } from "../stores/authStore";

export type AuthProviderName = "cognito" | "clerk";

/**
 * Federated identity providers the template can start a redirect sign-in with.
 * Kept deliberately narrow: each name needs an identity provider registered on
 * the provider side (see `scripts/create-cognito-pool.sh`).
 */
export type SocialAuthProviderName = "google" | "apple";

/** Sign-in / sign-up either finish or require an emailed confirmation code. */
export interface AuthFlowResult {
  status: "complete" | "needsConfirmation";
}

export interface ConfirmSignUpResult {
  status: "complete";
  /** True when the provider established a session during confirmation. */
  autoSignedIn: boolean;
}

export interface ForgotPasswordResult {
  /** `codeSent` → show the code + new-password form; `done` → nothing to enter. */
  status: "codeSent" | "done";
}

/**
 * Normalized auth error codes. Screens map these to friendly copy; anything
 * a provider can't classify surfaces as `unknown` with the SDK's message.
 */
export type AuthErrorCode =
  | "userNotConfirmed"
  | "incorrectCredentials"
  | "userNotFound"
  | "userExists"
  | "invalidPassword"
  | "codeMismatch"
  | "codeExpired"
  | "limitExceeded"
  /** The provider signed the person in, and then the session could not be read. Trying again reads it again. */
  | "sessionUnread"
  /** The active provider (or its env config) can't run this flow at all. */
  | "unsupported"
  | "unknown";

export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

export function isAuthError(error: unknown): error is AuthError {
  return error instanceof AuthError;
}

/** Session-level changes pushed from the provider SDK to the auth store. */
export type AuthChangeEvent =
  /** There is a session: a new one, or one whose token could be refreshed. */
  | { type: "signedIn" }
  | { type: "signedOut" }
  /** The session is over for good. Never for a refresh that can be tried again. */
  | { type: "sessionExpired" }
  /** A redirect sign-in came back without a session. Says nothing about one that was there before. */
  | { type: "signInFailed" };

export interface AuthClient {
  /**
   * One-time async setup (SDK configuration, waiting for the provider to
   * hydrate its session). Idempotent; callers may invoke it repeatedly.
   */
  init(): Promise<void>;

  /**
   * Resolve the current user, or null when it is certain that no session
   * exists. Rejects when it cannot tell (offline, throttled, SDK not loaded).
   */
  getCurrentUser(): Promise<User | null>;

  /** Bearer token for API requests, or null when unauthenticated. */
  getToken(): Promise<string | null>;

  signIn(params: { email: string; password: string }): Promise<AuthFlowResult>;

  /**
   * Start a passwordless sign-in: the provider emails a one-time code.
   * `needsConfirmation` means "code sent, collect it and call
   * `confirmSignInCode`"; `complete` means the provider already had a session.
   */
  signInWithEmailCode(params: { email: string }): Promise<AuthFlowResult>;

  /**
   * Finish the in-flight email-code sign-in. No email parameter: the pending
   * challenge lives in the provider SDK, so this continues whatever
   * `signInWithEmailCode` started in this process. If that state is gone (app
   * restart), it rejects and the caller requests a fresh code.
   */
  confirmSignInCode(params: { code: string }): Promise<{ status: "complete" }>;

  /**
   * Launch a federated sign-in redirect. Resolves once the redirect is handed
   * to the browser — the session itself arrives later through `onAuthChange`.
   * Rejects with `AuthError("unsupported")` when the provider isn't configured
   * for federated sign-in.
   */
  signInWithProvider(provider: SocialAuthProviderName): Promise<void>;

  /**
   * Create an account. `password` is optional: omitting it asks the provider for
   * a passwordless account, which the emailed confirmation code finishes
   * (`confirmSignUp`) and which signs in through `signInWithEmailCode`
   * thereafter — there is no password to offer, ever. Providers that can't
   * create an account without a password reject with
   * `AuthError("unsupported")`.
   */
  signUp(params: { email: string; password?: string }): Promise<AuthFlowResult>;
  confirmSignUp(params: { email: string; code: string }): Promise<ConfirmSignUpResult>;
  resendCode(email: string): Promise<void>;
  forgotPassword(email: string): Promise<ForgotPasswordResult>;
  resetPassword(params: {
    email: string;
    code: string;
    newPassword: string;
  }): Promise<void>;
  signOut(): Promise<void>;

  /**
   * Delete the signed-in user's account at the provider. Optional: a provider
   * that cannot do this from the app leaves it undefined, and the profile
   * screen hides its Delete account row. The session is gone afterwards either
   * way; callers still sign out to clear local state.
   */
  deleteAccount?(): Promise<void>;

  /**
   * Subscribe to session changes originating in the SDK (token refresh
   * failures, sign-out in another tab, OAuth redirects). Returns an
   * unsubscribe function.
   */
  onAuthChange(callback: (event: AuthChangeEvent) => void): () => void;
}
