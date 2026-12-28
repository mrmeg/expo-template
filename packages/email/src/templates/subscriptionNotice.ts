import { button, callout, details, finePrint, heading, paragraph, type Block, type DetailRow } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type RenderedEmail } from "../render";
import { baseValues, breakPlaceholders, copyReader, optionalText, requireText, type TemplateOptions } from "./shared";

export type SubscriptionNoticeKind = "trialEnding" | "renewed" | "paymentFailed" | "canceled";

export interface SubscriptionNoticeData {
  kind: SubscriptionNoticeKind;
  /** The plan's name. */
  plan: string;
  /** Where they manage the subscription or update the payment method. */
  url: string;
  /** Formatted: when the trial ends, when it renewed, when payment was due, or when access ends. */
  date?: string;
  /** Formatted amount: the price after the trial, the renewal, or what failed. */
  amount?: string;
}

export const subscriptionNoticeCopy = {
  planLabel: "Plan",
  trialEndingSubject: "Your {product} trial ends soon",
  trialEndingHeading: "Your trial ends soon",
  trialEndingBody: "Your {plan} trial ends soon. After that, your subscription starts and renews automatically.",
  trialEndingDateLabel: "Trial ends",
  trialEndingAmountLabel: "Price after the trial",
  trialEndingButton: "Manage subscription",
  trialEndingIgnore: "If you do nothing, your {plan} plan starts when the trial ends. To change or cancel it, manage your subscription before then.",
  renewedSubject: "Your {product} subscription renewed",
  renewedHeading: "Your subscription renewed",
  renewedBody: "Your {plan} plan renewed. Your receipt is in your billing history.",
  renewedDateLabel: "Renewed on",
  renewedAmountLabel: "Amount",
  renewedButton: "View billing",
  renewedIgnore: "Nothing else is needed. Your plan keeps renewing until you cancel it.",
  paymentFailedSubject: "Your {product} payment didn't go through",
  paymentFailedHeading: "Your payment didn't go through",
  paymentFailedBody: "We couldn't charge your payment method for your {plan} plan. Update it to keep your subscription.",
  paymentFailedDateLabel: "Due",
  paymentFailedAmountLabel: "Amount",
  paymentFailedButton: "Update payment method",
  paymentFailedIgnore: "If nothing changes, we'll try the charge again. If it keeps failing, your subscription ends.",
  canceledSubject: "Your {product} subscription is canceled",
  canceledHeading: "Your subscription is canceled",
  canceledBody: "Your {plan} plan is canceled. You keep access until the end of the current period.",
  canceledDateLabel: "Access ends",
  canceledAmountLabel: "Amount",
  canceledButton: "Manage subscription",
  canceledIgnore: "Nothing else is needed. You won't be charged again.",
  footerNote: "You're getting this because you subscribe to {product}.",
};

export type SubscriptionNoticeCopy = typeof subscriptionNoticeCopy;

const KINDS: readonly SubscriptionNoticeKind[] = ["trialEnding", "renewed", "paymentFailed", "canceled"];

export const subscriptionNoticeSample: SubscriptionNoticeData = {
  kind: "paymentFailed",
  plan: "Pro",
  amount: "$12.00",
  date: "8 December 2026",
  url: "https://acme.example.com/billing",
};

/** Trial ending, renewed, payment failed, canceled. */
export function subscriptionNotice(
  brand: EmailBrand,
  data: SubscriptionNoticeData,
  options: TemplateOptions<SubscriptionNoticeCopy> = {},
): RenderedEmail {
  const kind = data?.kind;
  if (!KINDS.includes(kind)) throw new Error(`subscriptionNotice: data.kind must be one of ${KINDS.join(", ")}`);
  // From the billing provider: a "{{" in a plan name is kept as text.
  const optional = (value: string | undefined): string | undefined => (value === undefined ? undefined : breakPlaceholders(value));
  const plan = breakPlaceholders(requireText("subscriptionNotice", data.plan, "plan"));
  const url = requireText("subscriptionNotice", data.url, "url");
  const date = optional(optionalText("subscriptionNotice", data.date, "date"));
  const amount = optional(optionalText("subscriptionNotice", data.amount, "amount"));
  const t = copyReader("subscriptionNotice", subscriptionNoticeCopy, options.copy, { ...baseValues(brand), plan, date, amount });
  const k = (field: "Subject" | "Heading" | "Body" | "DateLabel" | "AmountLabel" | "Button" | "Ignore") =>
    t(`${kind}${field}` as keyof SubscriptionNoticeCopy);

  const rows: DetailRow[] = [{ label: t("planLabel"), value: plan }];
  if (amount) rows.push({ label: k("AmountLabel"), value: amount });
  if (date) rows.push({ label: k("DateLabel"), value: date });

  const blocks: Block[] = [
    heading(k("Heading")),
    kind === "paymentFailed" ? callout("warning", k("Body")) : paragraph(k("Body")),
    details(rows),
    button(k("Button"), url),
    finePrint(k("Ignore")),
  ];

  return renderEmail({
    brand,
    mode: "product",
    kind: "transactional",
    subject: k("Subject"),
    preheader: k("Body"),
    footerNote: t("footerNote"),
    lang: options.lang,
    dir: options.dir,
    footerCopy: options.footerCopy,
    sender: options.sender,
    allowInsecureUrls: options.allowInsecureUrls,
    blocks,
  });
}
