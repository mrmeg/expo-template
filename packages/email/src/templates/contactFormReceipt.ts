import { finePrint, heading, paragraph } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type RenderedEmail } from "../render";
import { baseValues, copyReader, type TemplateOptions } from "./shared";

/**
 * Deliberately empty: the receipt never repeats what the visitor typed. A contact
 * form sends it to whatever address was entered, so echoing a name or message
 * would let anyone mail their own text, under your brand, to anyone.
 */
export type ContactFormReceiptData = Record<string, never>;

export const contactFormReceiptCopy = {
  subject: "Your message to {product} arrived",
  heading: "We got your message",
  body: "Thanks for writing to {product}. Someone will reply by email if your message needs an answer.",
  ignore: "You don't need to do anything else. If you didn't write to us, ignore this email.",
  preheader: "Thanks for writing to {product}.",
  footerNote: "You're getting this because this address was entered in the {product} contact form.",
};

export type ContactFormReceiptCopy = typeof contactFormReceiptCopy;

export const contactFormReceiptSample: ContactFormReceiptData = {};

/** The note to a visitor that their message arrived. */
export function contactFormReceipt(
  brand: EmailBrand,
  _data: ContactFormReceiptData = {},
  options: TemplateOptions<ContactFormReceiptCopy> = {},
): RenderedEmail {
  const t = copyReader("contactFormReceipt", contactFormReceiptCopy, options.copy, baseValues(brand));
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
    blocks: [heading(t("heading")), paragraph(t("body")), finePrint(t("ignore"))],
  });
}
