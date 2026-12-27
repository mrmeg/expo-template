/**
 * The browser's side of `shared/ssrSession.ts`: what a page can draw before the
 * session is read, which on a slow phone takes seconds. Web only.
 */
import { Platform } from "react-native";
import { detectSignedInFromRequestScope, parseSignedInCookie, signedInCookieString } from "@/shared/ssrSession";

/**
 * Whether the visitor is most likely signed out, while the store still says
 * "loading". Read it once, in lazy state, for the first render. Someone signed
 * in with no cookie yet sees the signed-out page until their session is read.
 */
export function looksSignedOut(): boolean {
  if (Platform.OS !== "web") return false;
  return !(typeof document === "undefined" ? detectSignedInFromRequestScope() : parseSignedInCookie(document.cookie));
}

/** Also call it as a sign-in leaves the page, so coming back shows a spinner and not the form again. */
export function rememberSignedIn(signedIn: boolean): void {
  if (Platform.OS === "web" && typeof document !== "undefined") document.cookie = signedInCookieString(signedIn);
}
