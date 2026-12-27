// Whether this browser was signed in last time. Companion to `ssrNavRail.ts`:
// the session itself lives where only the browser can read it, so without a
// signal in the request the server cannot tell a new visitor from a signed-in
// one, and sent both a spinner. The client mirrors one bit into a cookie; the
// server and the first client render read the same bytes, so hydration matches.
//
// A hint for what to draw first and nothing else. It proves nothing about who
// is asking: never use it to allow a request or to send private data.
import { requestHeaders } from "expo-server";

const COOKIE_NAME = "signed-in";
const COOKIE_PATTERN = new RegExp(`(?:^|;)\\s*${COOKIE_NAME}=([^;]*)`);
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

/** True only for an exact `signed-in=1`. */
export function parseSignedInCookie(cookieHeader: string | null | undefined): boolean {
  return cookieHeader?.match(COOKIE_PATTERN)?.[1].trim() === "1";
}

/** Reads the request scope; outside a request nothing is known, so `true` keeps the spinner. */
export function detectSignedInFromRequestScope(): boolean {
  try {
    return parseSignedInCookie(requestHeaders().get("cookie"));
  } catch {
    return true;
  }
}

/** The string the client writes to `document.cookie`; signed out expires it. */
export function signedInCookieString(signedIn: boolean): string {
  return `${COOKIE_NAME}=${signedIn ? 1 : ""}; path=/; max-age=${signedIn ? COOKIE_MAX_AGE : 0}; SameSite=Lax`;
}
