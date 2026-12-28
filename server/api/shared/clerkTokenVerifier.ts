/**
 * Clerk-backed `TokenVerifier` implementation.
 *
 * Wraps `@clerk/backend`'s `verifyToken` so the helper in `auth.ts` stays a
 * pure interface with no Clerk dependency. The SDK resolves and caches the
 * instance's JWKs internally, keyed by the secret key.
 *
 * The verifier expects a Clerk session token (what the Expo SDK's
 * `session.getToken()` returns) and nothing else: a token from a named JWT
 * template is signed by the same key, but it is made for another service, and
 * any signed-in user can mint one from every template the instance has, so its
 * `email` or `roles` would be taken for this app's. Standard session-token
 * claims carry the user id in `sub`; email, `email_verified` and `roles` are
 * present only when the session token is customized to include them
 * (Clerk dashboard, Sessions). Map `roles` from `user.public_metadata` or
 * private server data, never `user.unsafe_metadata`, which users edit.
 */

import type { AuthenticatedUser, TokenVerifier } from "./auth";

type ClerkBackend = Pick<typeof import("@clerk/backend"), "verifyToken">;

/** The `cat` header Clerk puts on session tokens; template and machine tokens carry others. */
const SESSION_TOKEN_CATEGORY = "cl_B7d4PD111AAA";

export interface ClerkTokenVerifierOptions {
  secretKey: string;
  /**
   * Web origins whose tokens are accepted (`CLERK_AUTHORIZED_PARTIES`). Native
   * session tokens name no origin, so a token without one still passes.
   */
  authorizedParties?: readonly string[];
  /**
   * Loads `@clerk/backend`. Defaults to a lazy `import()`, so the SDK loads
   * only once Clerk is the active provider. Tests pass the module in
   * directly, because Jest cannot execute `import()`.
   */
  loadBackend?: () => Promise<ClerkBackend>;
}

export function createClerkTokenVerifier(
  options: ClerkTokenVerifierOptions,
): TokenVerifier {
  const loadBackend = options.loadBackend ?? (() => import("@clerk/backend"));
  return {
    async verify(token) {
      const { verifyToken } = await loadBackend();
      const payload = (await verifyToken(token, { secretKey: options.secretKey })) as unknown as Record<string, unknown>;
      // After the signature check: the header is covered by it.
      if (tokenCategory(token) !== SESSION_TOKEN_CATEGORY || typeof payload.sid !== "string") {
        throw new Error("Only Clerk session tokens are accepted, not JWT template or machine tokens");
      }
      const parties = options.authorizedParties ?? [];
      if (parties.length > 0 && payload.azp !== undefined && !parties.includes(payload.azp as string)) {
        throw new Error("Clerk token was issued to an origin outside CLERK_AUTHORIZED_PARTIES");
      }
      return toAuthenticatedUser(payload);
    },
  };
}

function tokenCategory(token: string): unknown {
  try {
    const header = (token.split(".")[0] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    return (JSON.parse(atob(header)) as { cat?: unknown }).cat;
  } catch {
    return undefined;
  }
}

function toAuthenticatedUser(payload: Record<string, unknown>): AuthenticatedUser {
  const sub = typeof payload.sub === "string" ? payload.sub : null;
  if (!sub) {
    throw new Error("Clerk token payload missing 'sub'");
  }

  const email = typeof payload.email === "string" ? payload.email : null;
  const username =
    typeof payload.username === "string" ? payload.username : null;

  return { userId: sub, email, username, claims: payload };
}
