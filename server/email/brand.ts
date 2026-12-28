/**
 * The starter's email brand: the name, origin, logo and footer every email from
 * this app is rendered with (`@mrmeg/email`). `bun run email:preview` renders
 * the default templates with it; `bun run auth:emails` renders the Cognito ones.
 *
 * A fork changes `.env`, not this file:
 *
 *   EXPO_PUBLIC_APP_NAME   the product name (through `app.identity.js`)
 *   EXPO_PUBLIC_APP_URL    the public https origin; links and the logo
 *                          (`public/email/logo.png`, `logo-dark.png`) hang off it
 *   SES_FROM_EMAIL         From, `Name <address>` or a bare address
 *   EMAIL_REPLY_TO         Reply-To (default: SUPPORT_EMAIL)
 *   SUPPORT_EMAIL          the footer's support line
 *   EMAIL_LEGAL_NAME       the company that owns the product, in the footer
 *   EMAIL_POSTAL_ADDRESS   one line; bulk mail refuses to render without it
 *
 * With EXPO_PUBLIC_APP_URL unset the brand falls back to https://example.com
 * and no logo, so previews work on a fresh clone. A localhost origin throws: no
 * reader can open it. It throws when an email is rendered, not when this file is
 * imported, so a server function that can send mail still runs in development.
 * `bun run email:preview` uses the fallback in place of localhost.
 * `bun run auth:emails` stores neither: it refuses the fallback and localhost,
 * and `--app-url https://…` gives it the public origin while `.env` keeps
 * localhost for development.
 *
 * The design is the app's: colours, corners and fonts from
 * `shared/config/brandTheme.ts`, spacing from the kit's scale, and the kit's
 * type sizes, which are the package's defaults (a root test holds them equal).
 * Nothing here needs editing when the design changes.
 */
import { defineEmailBrand, emailThemeFromKit, type EmailBrand, type EmailBrandInput } from "@mrmeg/email";

import { spacing } from "@mrmeg/expo-ui/constants/spacing";

import { brandColors, brandFonts, brandShape } from "@/shared/config/brandTheme";
import { getAppIdentity } from "@/app.identity";

type Env = Record<string, string | undefined>;

/** The origin used while EXPO_PUBLIC_APP_URL is unset. */
export const FALLBACK_EMAIL_URL = "https://example.com";

/** `Acme <hello@acme.com>`, `"Acme" <hello@acme.com>` or `hello@acme.com`, as `{ name?, email }`. */
export function parseFromAddress(value: string): { name?: string; email: string } {
  const match = /^\s*"?([^"<]*?)"?\s*<([^<>\s]+)>\s*$/.exec(value);
  if (!match) return { email: value.trim() };
  const name = match[1]?.trim();
  return name ? { name, email: match[2] as string } : { email: match[2] as string };
}

/** The brand input, read from `env`. */
export function emailBrandInput(env: Env = process.env): EmailBrandInput {
  const read = (key: string) => {
    const value = env[key]?.trim();
    return value ? value : undefined;
  };
  const appUrl = read("EXPO_PUBLIC_APP_URL")?.replace(/\/+$/, "");

  const input: EmailBrandInput = {
    name: getAppIdentity(env).name,
    url: appUrl ?? FALLBACK_EMAIL_URL,
    ...emailThemeFromKit({ colors: brandColors, shape: brandShape, fonts: brandFonts, spacing }),
  };
  if (appUrl && appUrl !== FALLBACK_EMAIL_URL) {
    input.logo = { url: `${appUrl}/email/logo.png`, darkUrl: `${appUrl}/email/logo-dark.png`, width: 48, height: 48 };
  }
  const from = read("SES_FROM_EMAIL");
  if (from) input.from = parseFromAddress(from);
  const replyTo = read("EMAIL_REPLY_TO");
  if (replyTo) input.replyTo = replyTo;
  const supportEmail = read("SUPPORT_EMAIL");
  if (supportEmail) input.support = { email: supportEmail };
  const legalName = read("EMAIL_LEGAL_NAME");
  if (legalName) input.legalName = legalName;
  const address = read("EMAIL_POSTAL_ADDRESS");
  if (address) input.address = address;
  return input;
}

let brand: EmailBrand | undefined;

/** The app's brand, built from `process.env` the first time it is asked for: `receipt(getEmailBrand(), data)`. */
export function getEmailBrand(): EmailBrand {
  brand ??= defineEmailBrand(emailBrandInput());
  return brand;
}

export default getEmailBrand;
