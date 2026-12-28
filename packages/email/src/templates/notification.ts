import { button, heading, paragraph, type Block } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type EmailKind, type EmailUnsubscribe, type RenderedEmail } from "../render";
import { baseValues, bodyBlocks, breakPlaceholders, copyReader, firstText, optionalText, requireText, truncate, type TemplateOptions } from "./shared";

export interface NotificationData {
  /** The heading, and the subject unless `subject` is given. */
  title: string;
  /** One or more paragraphs (strings) or blocks. Say what happens if the reader does nothing. */
  body: string | Block | ReadonlyArray<string | Block>;
  /** The one optional button. */
  action?: { label: string; url: string };
  /** Default: `{product}: {title}` (the `subject` copy). */
  subject?: string;
  /** Default: the first paragraph. */
  preheader?: string;
  /** Why they got this, one sentence. */
  footerNote?: string;
  /** Default `transactional`; `bulk` needs `unsubscribe` and `brand.address`. */
  kind?: EmailKind;
  unsubscribe?: EmailUnsubscribe;
}

export const notificationCopy = {
  subject: "{product}: {title}",
};

export type NotificationCopy = typeof notificationCopy;

export const notificationSample: NotificationData = {
  title: "Your export is ready",
  body: [
    "The export of your workspace finished. It includes every project, task and comment as of this morning.",
    "The download stays available for a week. After that, start a new export from settings.",
  ],
  action: { label: "Download export", url: "https://acme.example.com/exports/latest" },
  footerNote: "You're getting this because you started an export in Acme.",
};

/** A title, one or more paragraphs or blocks, and an optional button. */
export function notification(
  brand: EmailBrand,
  data: NotificationData,
  options: TemplateOptions<NotificationCopy> = {},
): RenderedEmail {
  // Titles often carry someone's words (a file or project name): a "{{" is kept as text.
  const title = breakPlaceholders(requireText("notification", data?.title, "title"));
  const body = bodyBlocks("notification", data.body, "body");
  const t = copyReader("notification", notificationCopy, options.copy, { ...baseValues(brand), title });
  const blocks: Block[] = [heading(title), ...body];
  if (data.action) blocks.push(button(requireText("notification", data.action.label, "action.label"), requireText("notification", data.action.url, "action.url")));

  return renderEmail({
    brand,
    mode: "product",
    kind: data.kind ?? "transactional",
    subject: optionalText("notification", data.subject, "subject") ?? t("subject"),
    preheader: optionalText("notification", data.preheader, "preheader") ?? truncate(firstText(body) ?? title, 140),
    footerNote: optionalText("notification", data.footerNote, "footerNote"),
    unsubscribe: data.unsubscribe,
    lang: options.lang,
    dir: options.dir,
    footerCopy: options.footerCopy,
    sender: options.sender,
    allowInsecureUrls: options.allowInsecureUrls,
    blocks,
  });
}
