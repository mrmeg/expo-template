/** What goes into a render and what comes out, and the limits on it. */
import type { Block } from "../blocks";
import type { EmailBrand } from "../brand";

export type EmailMode = "product" | "letter";
export type EmailKind = "transactional" | "bulk";

export interface EmailUnsubscribe {
  /** One-click unsubscribe endpoint; it must accept a POST (RFC 8058). */
  url: string;
  /** A page to change which emails they get. */
  preferencesUrl?: string;
  /** An address (or `mailto:` URL) that unsubscribes whoever writes to it. */
  mailto?: string;
}

/** The footer's own words, for translations. `{product}`, `{url}` and `{email}` are filled in. */
export interface FooterCopy {
  sentBy: string;
  supportBoth: string;
  supportUrl: string;
  supportEmail: string;
  unsubscribe: string;
  preferences: string;
}

export const footerCopy: FooterCopy = {
  sentBy: "Sent by {product}",
  supportBoth: "Questions? Visit {url} or write to {email}.",
  supportUrl: "Questions? Visit {url}.",
  supportEmail: "Questions? Write to {email}.",
  unsubscribe: "Unsubscribe",
  preferences: "Email preferences",
};

/** A business the product sends for, such as a shop on a marketplace: its name and colour lead the email. */
export interface EmailSender {
  /** Shown in the header instead of the product, which stays in the footer. */
  name: string;
  /** `#rgb` or `#rrggbb`, any colour: the ink on it is black or white, whichever reads at 4.5:1. */
  color: string;
}

export interface RenderEmailInput {
  brand: EmailBrand;
  /** Product mode only: lead with this business instead of the brand. Set From and Reply-To where you send. */
  sender?: EmailSender;
  /** `product`: logo, one card (none in the `open` layout), footer. `letter`: no card, reading-size text, as from a person. */
  mode: EmailMode;
  /** `bulk` needs `unsubscribe.url` and `brand.address`. */
  kind: EmailKind;
  /** Plain text, at most 140 characters. */
  subject: string;
  /** The inbox preview line, hidden in the body. */
  preheader: string;
  blocks: readonly Block[];
  unsubscribe?: EmailUnsubscribe;
  /** Why they got this email, one sentence, shown in the footer. */
  footerNote?: string;
  /** `lang` on `<html>`; default `en`. */
  lang?: string;
  /** Text direction on `<html>`; default `rtl` when `lang` is Arabic, Hebrew, Persian or Urdu, else `ltr`. */
  dir?: "ltr" | "rtl";
  /** Override the footer's words (translations). */
  footerCopy?: Partial<FooterCopy>;
  /**
   * Take `{{` in text as text. Set it when the blocks hold what someone typed (an
   * address, a name), or that person can stop the email by typing `{{`.
   */
  literalText?: boolean;
  /** Keep SES click tracking off this email's links (`ses:no-track`): set it when a link carries a token. */
  noTracking?: boolean;
  /** Permit `http://localhost` links and images, for local development only. */
  allowInsecureUrls?: boolean;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
  /** `List-Unsubscribe` and `List-Unsubscribe-Post` when `unsubscribe` is set. */
  headers: Record<string, string>;
  /** `"Name" <email>` from `brand.from`. */
  from: string | undefined;
  replyTo: string | undefined;
}

/** Cognito's limit, and a good one for every inbox. */
export const MAX_SUBJECT_LENGTH = 140;
/** Gmail clips a message at about 102 KB of HTML; stay under this. */
export const MAX_HTML_BYTES = 100_000;
