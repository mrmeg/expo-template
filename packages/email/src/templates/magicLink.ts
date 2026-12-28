import { button, finePrint, heading, paragraph } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type RenderedEmail } from "../render";
import { baseValues, copyReader, requireText, type TemplateOptions } from "./shared";

export interface MagicLinkData {
  /** The one-tap sign-in link. */
  url: string;
}

export const magicLinkCopy = {
  subject: "Your {product} sign-in link",
  heading: "Sign in to {product}",
  body: "Use this link to sign in to {product}. It works once and expires shortly.",
  button: "Sign in",
  ignore: "If you didn't ask for this, you can ignore this email. No one can sign in without the link.",
  preheader: "Your link to sign in to {product}. It expires shortly.",
  footerNote: "You're getting this because this address was entered in {product}.",
};

export type MagicLinkCopy = typeof magicLinkCopy;

export const magicLinkSample: MagicLinkData = { url: "https://acme.example.com/auth/link?token=sample-token" };

/** A one-tap sign-in link. */
export function magicLink(brand: EmailBrand, data: MagicLinkData, options: TemplateOptions<MagicLinkCopy> = {}): RenderedEmail {
  const url = requireText("magicLink", data?.url, "url");
  const t = copyReader("magicLink", magicLinkCopy, options.copy, baseValues(brand));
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
