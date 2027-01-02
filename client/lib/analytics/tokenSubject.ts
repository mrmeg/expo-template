/**
 * The user id inside a session token (a JWT's `sub`, which is the id both
 * Cognito and Clerk give the app), or null when there is none to read. Not
 * verified: only the server can do that. This says whose token it is on the
 * device that holds it.
 */
export function tokenSubject(token: string): string | null {
  try {
    const payload = (token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const claims: unknown = JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "=")));
    const subject = (claims as { sub?: unknown } | null)?.sub;
    return typeof subject === "string" && subject ? subject : null;
  } catch {
    return null;
  }
}
