/**
 * The list the preview CLI and the tests walk: every default template with its
 * realistic sample data and the least data it renders with. Not exported from
 * the package.
 */
import type { EmailBrand } from "../brand";
import type { RenderedEmail } from "../render";
import { sampleBrand } from "../sample";
import { accountDeletion, accountDeletionSample } from "./accountDeletion";
import { contactFormReceipt, contactFormReceiptSample } from "./contactFormReceipt";
import { contactFormRelay, contactFormRelaySample } from "./contactFormRelay";
import { invite, inviteSample } from "./invite";
import { letter, letterSample } from "./letter";
import { magicLink, magicLinkSample } from "./magicLink";
import { notification, notificationSample } from "./notification";
import { opsAlert, opsAlertSample } from "./opsAlert";
import { passwordReset, passwordResetSample } from "./passwordReset";
import { receipt, receiptSample } from "./receipt";
import { subscriptionNotice, subscriptionNoticeSample } from "./subscriptionNotice";
import { verificationCode, verificationCodeSample } from "./verificationCode";
import { welcome, welcomeSample } from "./welcome";

export interface DefaultTemplate {
  name: string;
  /** Renders with the realistic sample data defined beside the template. */
  sample(brand: EmailBrand): RenderedEmail;
  /** Renders with only the data the template requires. */
  minimal(brand: EmailBrand): RenderedEmail;
}

const LINK = "https://acme.example.com/a";

/**
 * The samples name the sample brand in their words ("Founder, Acme"); a preview
 * for another brand reads that brand's name instead. Links keep the example
 * domain.
 */
function asBrand<T>(data: T, brand: EmailBrand): T {
  if (brand.name === sampleBrand.name) return data;
  const swap = (value: unknown): unknown => {
    if (typeof value === "string") return value.split(sampleBrand.name).join(brand.name);
    if (Array.isArray(value)) return value.map(swap);
    if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, swap(entry)]));
    return value;
  };
  return swap(data) as T;
}

/** The other forms of the templates that have several, for the preview alone. */
export const PREVIEW_VARIANTS: readonly Pick<DefaultTemplate, "name" | "sample">[] = [
  ...(["signUp", "emailChange", "passwordReset"] as const).map((purpose) => ({
    name: `verificationCode-${purpose}`,
    sample: (b: EmailBrand) => verificationCode(b, { ...verificationCodeSample, purpose }),
  })),
  { name: "verificationCode-generic", sample: (b) => verificationCode(b, { code: verificationCodeSample.code }) },
  { name: "invite-joinCode", sample: (b) => invite(b, { ...asBrand(inviteSample, b), url: undefined, joinCode: "RIVERA-2026" }) },
  ...(["trialEnding", "renewed", "canceled"] as const).map((kind) => ({
    name: `subscriptionNotice-${kind}`,
    sample: (b: EmailBrand) => subscriptionNotice(b, { ...asBrand(subscriptionNoticeSample, b), kind }),
  })),
  { name: "accountDeletion-finalized", sample: (b) => accountDeletion(b, { stage: "finalized" }) },
];

/** Every default template, in the order the preview index lists them. */
export const DEFAULT_TEMPLATES: readonly DefaultTemplate[] = [
  { name: "verificationCode", sample: (b) => verificationCode(b, asBrand(verificationCodeSample, b)), minimal: (b) => verificationCode(b, { code: "123456" }) },
  { name: "magicLink", sample: (b) => magicLink(b, asBrand(magicLinkSample, b)), minimal: (b) => magicLink(b, { url: LINK }) },
  { name: "passwordReset", sample: (b) => passwordReset(b, asBrand(passwordResetSample, b)), minimal: (b) => passwordReset(b, { url: LINK }) },
  { name: "invite", sample: (b) => invite(b, asBrand(inviteSample, b)), minimal: (b) => invite(b, { inviterName: "Sam", groupName: "Ops", url: LINK }) },
  { name: "welcome", sample: (b) => welcome(b, asBrand(welcomeSample, b)), minimal: (b) => welcome(b, {}) },
  { name: "receipt", sample: (b) => receipt(b, asBrand(receiptSample, b)), minimal: (b) => receipt(b, { items: [{ label: "Pro", amount: "$12.00" }], total: "$12.00", url: LINK }) },
  {
    name: "subscriptionNotice",
    sample: (b) => subscriptionNotice(b, asBrand(subscriptionNoticeSample, b)),
    minimal: (b) => subscriptionNotice(b, { kind: "renewed", plan: "Pro", url: LINK }),
  },
  {
    name: "accountDeletion",
    sample: (b) => accountDeletion(b, asBrand(accountDeletionSample, b)),
    minimal: (b) => accountDeletion(b, { stage: "finalized" }),
  },
  { name: "notification", sample: (b) => notification(b, asBrand(notificationSample, b)), minimal: (b) => notification(b, { title: "Done", body: "It finished." }) },
  {
    name: "contactFormRelay",
    sample: (b) => contactFormRelay(b, asBrand(contactFormRelaySample, b)),
    minimal: (b) => contactFormRelay(b, { name: "Priya", email: "priya@example.org", message: "Hello" }),
  },
  { name: "contactFormReceipt", sample: (b) => contactFormReceipt(b, asBrand(contactFormReceiptSample, b)), minimal: (b) => contactFormReceipt(b) },
  { name: "opsAlert", sample: (b) => opsAlert(b, asBrand(opsAlertSample, b)), minimal: (b) => opsAlert(b, { service: "worker", summary: "It crashed." }) },
  {
    name: "letter",
    sample: (b) => letter(b, asBrand(letterSample, b)),
    minimal: (b) => letter(b, { subject: "A note", body: "Hello.", signature: { name: "Alex" } }),
  },
];
