import { details, finePrint, heading, paragraph, quote, type DetailRow } from "../blocks";
import type { EmailBrand } from "../brand";
import type { RenderedEmail } from "../render";
import { renderTemplate } from "../renderTemplate";
import { truncate } from "../text";
import { isSafeAddress } from "../validate";
import { anyText, baseValues, copyReader, optionalText, outsideLine, requireText, type TemplateOptions } from "./shared";

export interface ContactFormRelayData {
  /** The visitor's name, as they typed it. */
  name: string;
  /** The visitor's address; the email's Reply-To when mail can be sent to it. */
  email: string;
  /** Their message; line breaks are kept. */
  message: string;
  /** A subject or topic they picked. */
  topic?: string;
  /** The page they wrote from. Shown as text; a mail client may still link it. */
  page?: string;
  /** Any other fields of the form. */
  fields?: readonly DetailRow[];
}

export const contactFormRelayCopy = {
  subject: "{product} contact form: message from {name}",
  heading: "Message from {name}",
  body: "{name} wrote through the contact form on {product}.",
  nameLabel: "Name",
  emailLabel: "Email",
  topicLabel: "Topic",
  fieldLabel: "Field",
  pageLabel: "Sent from",
  replyHint: "Reply to this email to answer {name} directly. If you don't reply, nothing is sent to them.",
  replyHintNoAddress: "Replying to this email won't reach {name}, because their address can't take a reply. Check the address they typed above.",
  preheader: "{name}: {excerpt}",
  footerNote: "You're getting this because this address receives messages from the {product} contact form.",
};

export type ContactFormRelayCopy = typeof contactFormRelayCopy;

export const contactFormRelaySample: ContactFormRelayData = {
  name: "Priya Shah",
  email: "priya@example.org",
  topic: "Pricing",
  message: "Hi,\nDo you offer a discount for schools? We have about forty teachers who would use it.\n\nThanks,\nPriya",
  page: "https://acme.example.com/pricing",
};

/**
 * A site visitor's message, relayed to the owner. Reply-To is the visitor, so a
 * reply goes straight to them; an address that cannot be one is only shown.
 * Everything the visitor typed is escaped and cut to fit, so nothing they type
 * can keep the message from arriving.
 */
export function contactFormRelay(
  brand: EmailBrand,
  data: ContactFormRelayData,
  options: TemplateOptions<ContactFormRelayCopy> = {},
): RenderedEmail {
  const typedName = outsideLine(anyText(data?.name));
  const typedEmail = requireText("contactFormRelay", data.email, "email");
  const replyTo = isSafeAddress(typedEmail) ? typedEmail : undefined;
  const email = truncate(outsideLine(typedEmail), 320);
  const fullName = truncate(typedName || email, 200);
  const name = truncate(fullName, 60);
  const message = requireText("contactFormRelay", data.message, "message");
  const topic = optionalText("contactFormRelay", data.topic, "topic");
  const page = optionalText("contactFormRelay", data.page, "page");
  const excerpt = truncate(outsideLine(message.slice(0, 1000)), 120);
  const t = copyReader("contactFormRelay", contactFormRelayCopy, options.copy, { ...baseValues(brand), name, excerpt });

  const rows: DetailRow[] = [
    { label: t("nameLabel"), value: fullName },
    { label: t("emailLabel"), value: email, copyable: true },
  ];
  if (topic) rows.push({ label: t("topicLabel"), value: outsideLine(topic) });
  if (page) rows.push({ label: t("pageLabel"), value: outsideLine(page) });
  for (const field of Array.isArray(data.fields) ? data.fields.slice(0, 501) : []) {
    rows.push({
      label: outsideLine(anyText(field?.label)) || t("fieldLabel"),
      value: anyText(field?.value),
    });
  }

  const rendered = renderTemplate(brand, options, {
    subject: t("subject"),
    preheader: t("preheader"),
    footerNote: t("footerNote"),
    blocks: [heading(t("heading")), paragraph(t("body")), quote(message, fullName), details(rows), finePrint(t(replyTo ? "replyHint" : "replyHintNoAddress"))],
  });
  return { ...rendered, replyTo };
}
