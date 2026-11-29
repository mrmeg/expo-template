/**
 * Who is calling: the `Authorization: Bearer` token, verified by the token
 * verifier `authBootstrap.ts` registers for the configured provider (Cognito
 * or Clerk). It runs before any transaction opens, once per request.
 *
 * Anything but a verified token is an anonymous caller (null), never an
 * error: a signed-in operation then refuses `unauthenticated` (401). With no
 * auth provider configured every caller is anonymous, so the server fails
 * closed like every other route.
 *
 * Only the bearer token counts, never a cookie: routes authenticate with the
 * header so a cross-site request cannot write as the visitor (see the CORS
 * policy, `server/api/shared/cors.ts`).
 */
import type { AuthenticatedUser } from "@/server/api/shared/auth";
import { ensureAuthBootstrapped } from "@/server/api/shared/authBootstrap";

import type { AppIdentity } from "./ops";

/** A `Request`, or the read-only `ImmutableRequest` a web loader receives. */
export type RequestLike = { readonly headers: { get(name: string): string | null } };

/** The bearer token on a request, or null. */
export function bearerToken(request: RequestLike): string | null {
  const header = request.headers.get("authorization");
  if (!header || !header.toLowerCase().startsWith("bearer ")) return null;
  return header.slice("bearer ".length).trim() || null;
}

function rolesFrom(claims: Record<string, unknown> | undefined): string[] {
  const raw = claims?.["cognito:groups"] ?? claims?.roles;
  return Array.isArray(raw) ? raw.filter((role): role is string => typeof role === "string") : [];
}

export function identityFromUser(user: AuthenticatedUser): AppIdentity {
  return { subject: user.userId, email: user.email ?? null, roles: rolesFrom(user.claims) };
}

/** The caller, or null when the request carries no token the configured verifier accepts. */
export async function resolveIdentity(request: RequestLike): Promise<AppIdentity | null> {
  const token = bearerToken(request);
  if (!token) return null;
  const verifier = ensureAuthBootstrapped();
  if (!verifier) return null;
  try {
    return identityFromUser(await verifier.verify(token));
  } catch {
    return null;
  }
}
