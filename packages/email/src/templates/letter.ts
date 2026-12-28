import { button, paragraph, signature, type Block } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type EmailKind, type EmailUnsubscribe, type RenderedEmail } from "../render";
import { baseValues, bodyBlocks, breakPlaceholders, copyReader, firstText, optionalText, requireText, truncate, type TemplateOptions } from "./shared";

export interface LetterData {
  subject: string;
  /** Paragraphs (strings) or blocks. */
  body: string | Block | ReadonlyArray<string | Block>;
  /** Who it is from. */
  signature: { name: string; role?: string };
  /** The reader's first name, for the greeting. Without it the letter starts with the body. */
  greetingName?: string;
  /** One optional link, shown as text (letters have no buttons). */
  action?: { label: string; url: string };
  /** Default: the first paragraph. */
  preheader?: string;
  footerNote?: string;
  /** Default `transactional`; a letter to a list is `bulk` and needs `unsubscribe` and `brand.address`. */
  kind?: EmailKind;
  unsubscribe?: EmailUnsubscribe;
}

export const letterCopy = {
  greeting: "Hi {name},",
  signOff: "Thanks,",
};

export type LetterCopy = typeof letterCopy;

export const letterSample: LetterData = {
  subject: "A note from the Acme team",
  greetingName: "Jordan",
  body: [
    "You've been using Acme for a month now, and I wanted to say thanks for trying it while it's still young.",
    "This week we shipped shared lists, the thing people asked for most. Anyone you invite can add, check off and reorder items, and changes show up for everyone at once.",
    "If something in Acme gets in your way, reply to this email. It comes straight to me, and I read every one.",
  ],
  action: { label: "See what's new in Acme", url: "https://acme.example.com/changelog" },
  signature: { name: "Alex Kim", role: "Founder, Acme" },
};

/** A personal note in letter mode, signed by a person. */
export function letter(brand: EmailBrand, data: LetterData, options: TemplateOptions<LetterCopy> = {}): RenderedEmail {
  const subject = requireText("letter", data?.subject, "subject");
  const body = bodyBlocks("letter", data.body, "body");
  const signer = requireText("letter", data.signature?.name, "signature.name");
  const role = optionalText("letter", data.signature?.role, "signature.role");
  // The reader's own name: a "{{" in it is kept as text.
  const greetingName = optionalText("letter", data.greetingName, "greetingName");
  const name = greetingName === undefined ? undefined : breakPlaceholders(greetingName);
  const t = copyReader("letter", letterCopy, options.copy, { ...baseValues(brand), name });

  const blocks: Block[] = [];
  if (name) blocks.push(paragraph(t("greeting")));
  blocks.push(...body);
  if (data.action) blocks.push(button(requireText("letter", data.action.label, "action.label"), requireText("letter", data.action.url, "action.url")));
  blocks.push(paragraph(t("signOff")), signature(role ? { name: signer, role } : { name: signer }));

  return renderEmail({
    brand,
    mode: "letter",
    kind: data.kind ?? "transactional",
    subject,
    preheader: optionalText("letter", data.preheader, "preheader") ?? truncate(firstText(body) ?? subject, 140),
    footerNote: optionalText("letter", data.footerNote, "footerNote"),
    unsubscribe: data.unsubscribe,
    lang: options.lang,
    dir: options.dir,
    footerCopy: options.footerCopy,
    sender: options.sender,
    allowInsecureUrls: options.allowInsecureUrls,
    blocks,
  });
}
