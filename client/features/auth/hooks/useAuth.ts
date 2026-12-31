import { useCallback } from "react";
import { accountDeleted, useAuthStore, initAuth } from "../stores/authStore";
import {
  AuthError,
  getAuthClient,
  type AuthClient,
  type SocialAuthProviderName,
} from "../provider";

async function requireAuthClient(): Promise<AuthClient> {
  const [client] = await Promise.all([getAuthClient(), initAuth()]);
  if (!client) {
    throw new AuthError("unknown", "Auth is not configured in this environment");
  }
  return client;
}

/**
 * The provider just established a session, so the store must re-read it even
 * inside the throttle window (see `InitializeOptions.force`).
 */
const SESSION_CHANGED = { force: true } as const;

/** Waits before each new read of a session the provider has just made. */
const READ_AGAIN_AFTER_MS = [300, 1_200];

/** Case counts: a pool can keep `Ada@` and `ada@` as two accounts. */
const sameEmail = (a: string, b: string) => a.trim() === b.trim();

const unreadError = () => new AuthError("sessionUnread", "Signed in, but the session could not be read");

/** Whom the provider signed in, while nobody has been able to read that session. */
let unread: { email: string } | null = null;
// Read by anyone, the provider's change events included, it is not unread any more.
useAuthStore.subscribe(({ state }) => {
  if (state === "authenticated") unread = null;
});
/** Who the sign-in code on its way is for: the code step does not say. */
let codeSentTo = "";

/** One forced read of the session: there is one, there is none, or it could not tell. */
async function readSession(): Promise<"in" | "none" | "unread"> {
  await useAuthStore.getState().initialize(SESSION_CHANGED);
  const { state, sessionUnread } = useAuthStore.getState();
  if (state === "authenticated") return "in";
  return sessionUnread ? "unread" : "none";
}

/**
 * Read the session the provider has just made. Resolves only when the store has
 * the person, so that a caller that closes a form or opens a page is right to;
 * else rejects with `sessionUnread`. With `optional`, none is an answer too.
 */
async function openSession(email: string, { optional = false } = {}): Promise<void> {
  unread = { email };
  for (const wait of [0, ...READ_AGAIN_AFTER_MS]) {
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    const session = await readSession();
    if (session === "in" || (optional && session === "none")) {
      unread = null;
      return;
    }
  }
  throw unreadError();
}

/**
 * The next try after `sessionUnread`. The password or the code was accepted and
 * a code works once, so read the session again rather than send it again.
 * "nothing" when no such session waits. One of somebody else is signed out: the
 * person typed another address, and must not end up in the first account.
 */
async function resumeSession(client: AuthClient, email: string): Promise<"in" | "none" | "nothing"> {
  if (!unread) return "nothing";
  if (!sameEmail(unread.email, email)) {
    await client.signOut();
    unread = null;
    return "nothing";
  }
  const session = await readSession();
  if (session === "unread") throw unreadError();
  unread = null;
  return session;
}

export function useAuth() {
  const { initialize, setPendingVerificationEmail } = useAuthStore();

  /**
   * Check if user is currently authenticated
   */
  const checkAuthState = useCallback(async () => {
    await initAuth();
    await initialize();
  }, [initialize]);

  /**
   * Sign in with email and password
   */
  const handleSignIn = useCallback(async ({ email, password }: { email: string; password: string }) => {
    const client = await requireAuthClient();
    if ((await resumeSession(client, email)) === "in") return { status: "complete" } as const;
    const result = await client.signIn({ email, password });

    if (result.status === "complete") await openSession(email);

    return result;
  }, []);

  /**
   * Start a passwordless sign-in — the provider emails a one-time code.
   * `needsConfirmation` means the caller should collect the code and call
   * `confirmSignInCode`.
   */
  const handleSignInWithEmailCode = useCallback(async ({ email }: { email: string }) => {
    const client = await requireAuthClient();
    if ((await resumeSession(client, email)) === "in") return { status: "complete" } as const;
    codeSentTo = email;
    const result = await client.signInWithEmailCode({ email });

    if (result.status === "complete") await openSession(email);

    return result;
  }, []);

  /**
   * Finish the in-flight email-code sign-in. The pending challenge lives in the
   * provider SDK, so no email is passed; a rejection means the code was wrong or
   * the challenge is gone and the caller should request a new one.
   */
  const handleConfirmSignInCode = useCallback(async ({ code }: { code: string }) => {
    const client = await requireAuthClient();
    if ((await resumeSession(client, codeSentTo)) === "in") return { status: "complete" } as const;
    const result = await client.confirmSignInCode({ code });

    await openSession(codeSentTo);

    return result;
  }, []);

  /**
   * Launch a federated sign-in redirect. Resolves once the browser has the
   * redirect; the session lands later through the provider's change events, so
   * callers show a pending state rather than treating this as "signed in".
   */
  const handleSignInWithProvider = useCallback(async (provider: SocialAuthProviderName) => {
    const client = await requireAuthClient();
    await client.signInWithProvider(provider);
  }, []);

  /**
   * Sign up with an email address, optionally with a password.
   *
   * Omitting the password creates a passwordless account: the emailed
   * confirmation code finishes sign-up, and `signInWithEmailCode` is how that
   * account signs in from then on.
   */
  const handleSignUp = useCallback(async ({
    email,
    password,
  }: {
    email: string;
    password?: string;
  }) => {
    const client = await requireAuthClient();
    // None is an answer here: the account exists and the pool made no session.
    // Signing up again would say that the address is taken.
    if ((await resumeSession(client, email)) !== "nothing") return { status: "complete" } as const;
    const result = await client.signUp({ email, password });

    if (result.status === "complete") {
      await openSession(email, { optional: true });
    } else {
      // Store email for verification screen
      setPendingVerificationEmail(email);
    }

    return result;
  }, [setPendingVerificationEmail]);

  /**
   * Confirm sign up with verification code
   */
  const handleConfirmSignUp = useCallback(async ({
    email,
    code,
  }: {
    email: string;
    code: string;
  }) => {
    const client = await requireAuthClient();
    if ((await resumeSession(client, email)) === "in") return { status: "complete", autoSignedIn: true } as const;
    const result = await client.confirmSignUp({ email, code });

    setPendingVerificationEmail(null);
    if (result.autoSignedIn) await openSession(email);

    return result;
  }, [setPendingVerificationEmail]);

  /**
   * Resend verification code
   */
  const handleResendCode = useCallback(async (email: string) => {
    const client = await requireAuthClient();
    await client.resendCode(email);
  }, []);

  /**
   * Request password reset
   */
  const handleForgotPassword = useCallback(async (email: string) => {
    const client = await requireAuthClient();
    return await client.forgotPassword(email);
  }, []);

  /**
   * Confirm password reset with code and new password
   */
  const handleResetPassword = useCallback(async ({
    email,
    code,
    newPassword,
  }: {
    email: string;
    code: string;
    newPassword: string;
  }) => {
    const client = await requireAuthClient();
    await client.resetPassword({ email, code, newPassword });
  }, []);

  /**
   * Sign out current user
   */
  const handleSignOut = useCallback(async () => {
    const { signOut } = useAuthStore.getState();
    await signOut();
  }, []);

  /**
   * Delete the account at the provider, then drop the local session. Rejects
   * with `AuthError("unsupported")` when the active client cannot delete from
   * the app; the profile screen hides its row in that case
   * (`useAccountCapabilities`). The provider-side sign-out may fail after the
   * user is gone; the store is reset regardless so the gate shows the sign-in
   * screen.
   */
  const handleDeleteAccount = useCallback(async () => {
    const client = await requireAuthClient();
    if (!client.deleteAccount) {
      throw new AuthError("unsupported", "This auth provider cannot delete accounts from the app");
    }
    const userId = useAuthStore.getState().user?.userId;
    await client.deleteAccount();
    if (userId) await accountDeleted(userId);
    try {
      await useAuthStore.getState().signOut();
    } catch {
      useAuthStore.getState().reset();
    }
  }, []);

  return {
    checkAuthState,
    signIn: handleSignIn,
    signInWithEmailCode: handleSignInWithEmailCode,
    confirmSignInCode: handleConfirmSignInCode,
    signInWithProvider: handleSignInWithProvider,
    signUp: handleSignUp,
    confirmSignUp: handleConfirmSignUp,
    resendCode: handleResendCode,
    forgotPassword: handleForgotPassword,
    resetPassword: handleResetPassword,
    signOut: handleSignOut,
    deleteAccount: handleDeleteAccount,
  };
}
