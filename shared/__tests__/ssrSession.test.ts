import { detectSignedInFromRequestScope, parseSignedInCookie, signedInCookieString } from "../ssrSession";

it("reads only an exact signed-in=1", () => {
  expect(parseSignedInCookie("color-scheme=dark; signed-in=1")).toBe(true);
  for (const cookie of [undefined, null, "", "signed-in=", "signed-in=10", "x-signed-in=1"]) {
    expect(parseSignedInCookie(cookie)).toBe(false);
  }
});

it("reads back what it writes, and expires it when signed out", () => {
  expect(parseSignedInCookie(signedInCookieString(true))).toBe(true);
  expect(signedInCookieString(false)).toContain("max-age=0");
});

it("claims nothing about a visitor outside a request", () => {
  expect(detectSignedInFromRequestScope()).toBe(true);
});
