import { details, finePrint, heading, paragraph, quote, type DetailRow } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type RenderedEmail } from "../render";
import { assertEmailAddress } from "../validate";
import { baseValues, breakPlaceholders, copyReader, optionalText, outsideLine, requireText, truncate, type TemplateOptions } from "./shared";

export interface ContactFormRelayData {
  /** The visitor's name, as they typed it. */
  name: string;
  /** The visitor's address; the email's Reply-To. */
  email: string;
  /** Their message; line breaks are kept. */
  message: string;
  /** A subject or topic they picked. */
  topic?: string;
  /** The page they wrote from. Shown as text, not a link. */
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
  pageLabel: "Sent from",
  replyHint: "Reply to this email to answer {name} directly. If you don't reply, nothing is sent to them.",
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
 * reply goes straight to them. Everything the visitor typed is escaped, and
 * their name is cut to fit the subject.
 */
export function contactFormRelay(
  brand: EmailBrand,
  data: ContactFormRelayData,
  options: TemplateOptions<ContactFormRelayCopy> = {},
): RenderedEmail {
  const fullName = outsideLine(requireText("contactFormRelay", data?.name, "name"));
  const name = truncate(fullName, 60);
  const email = assertEmailAddress(data.email, "contactFormRelay: data.email");
  const message = requireText("contactFormRelay", data.message, "message");
  const topic = optionalText("contactFormRelay", data.topic, "topic");
  const page = optionalText("contactFormRelay", data.page, "page");
  const excerpt = truncate(outsideLine(message), 120);
  const t = copyReader("contactFormRelay", contactFormRelayCopy, options.copy, { ...baseValues(brand), name, excerpt });

  const rows: DetailRow[] = [
    { label: t("nameLabel"), value: fullName },
    { label: t("emailLabel"), value: email },
  ];
  if (topic) rows.push({ label: t("topicLabel"), value: outsideLine(topic) });
  if (page) rows.push({ label: t("pageLabel"), value: outsideLine(page) });
  for (const [index, field] of (data.fields ?? []).entries()) {
    rows.push({
      label: outsideLine(requireText("contactFormRelay", field?.label, `fields[${index}].label`)),
      value: breakPlaceholders(String(field.value ?? "")),
    });
  }

  const rendered = renderEmail({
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
    blocks: [heading(t("heading")), paragraph(t("body")), quote(message, fullName), details(rows), finePrint(t("replyHint"))],
  });
  return { ...rendered, replyTo: email };
}
