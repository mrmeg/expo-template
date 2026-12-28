import { button, finePrint, heading, paragraph } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type RenderedEmail } from "../render";
import { baseValues, copyReader, requireText, type TemplateOptions } from "./shared";

export interface PasswordResetData {
  /** The reset link. A reset by code uses `verificationCode` with `purpose: "passwordReset"`. */
  url: string;
}

export const passwordResetCopy = {
  subject: "Reset your {product} password",
  heading: "Reset your password",
  body: "Someone asked to reset the password for your {product} account. If it was you, choose a new password.",
  button: "Choose a new password",
  ignore: "The link works once and expires shortly. If you didn't ask for it, ignore this email and your password stays the same.",
  preheader: "Choose a new password for your {product} account.",
  footerNote: "You're getting this because a password reset was requested for this address in {product}.",
};

export type PasswordResetCopy = typeof passwordResetCopy;

export const passwordResetSample: PasswordResetData = { url: "https://acme.example.com/reset-password?token=sample-token" };

/** Reset by link. */
export function passwordReset(
  brand: EmailBrand,
  data: PasswordResetData,
  options: TemplateOptions<PasswordResetCopy> = {},
): RenderedEmail {
  const url = requireText("passwordReset", data?.url, "url");
  const t = copyReader("passwordReset", passwordResetCopy, options.copy, baseValues(brand));
  return renderEmail({
    brand,
    mode: "product",
    kind: "transactional",
    subject: t("subject"),
    preheader: t("preheader"),
    footerNote: t("footerNote"),
    lang: options.lang,
    dir: options.dir,
    footerCopy: options.footerCopy,
    sender: options.sender,
    allowInsecureUrls: options.allowInsecureUrls,
    blocks: [heading(t("heading")), paragraph(t("body")), button(t("button"), url), finePrint(t("ignore"))],
  });
}
