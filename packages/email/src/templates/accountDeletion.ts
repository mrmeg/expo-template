import { button, callout, finePrint, heading, paragraph, type Block } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type RenderedEmail } from "../render";
import { baseValues, copyReader, optionalText, type TemplateOptions } from "./shared";

export type AccountDeletionStage = "scheduled" | "finalized";

export interface AccountDeletionData {
  stage: AccountDeletionStage;
  /** `scheduled`: when the account will be deleted, formatted. Required. */
  date?: string;
  /** `scheduled`: the link that cancels the deletion. Required. */
  cancelUrl?: string;
}

export const accountDeletionCopy = {
  scheduledSubject: "Your {product} account will be deleted",
  scheduledHeading: "Your account is scheduled for deletion",
  scheduledWarning: "Your {product} account and its data will be deleted on {date}.",
  scheduledBody: "You asked to delete your account. To keep it, cancel the deletion before then.",
  scheduledButton: "Keep my account",
  scheduledIgnore: "If you do nothing, the account is deleted on {date} and can't be recovered. If you didn't ask for this, keep your account and change your password.",
  finalizedSubject: "Your {product} account is deleted",
  finalizedHeading: "Your account is deleted",
  finalizedBody: "Your {product} account and its data are deleted, as you asked.",
  finalizedIgnore: "Nothing else is needed. This is the last email about this account. If you didn't ask for this, contact {product} support.",
  footerNote: "You're getting this because you asked to delete your {product} account.",
};

export type AccountDeletionCopy = typeof accountDeletionCopy;

export const accountDeletionSample: AccountDeletionData = {
  stage: "scheduled",
  date: "4 January 2027",
  cancelUrl: "https://acme.example.com/account/keep?token=sample-token",
};

/** Deletion scheduled (with the date and a way to cancel) and deletion done. */
export function accountDeletion(
  brand: EmailBrand,
  data: AccountDeletionData,
  options: TemplateOptions<AccountDeletionCopy> = {},
): RenderedEmail {
  const stage = data?.stage;
  if (stage !== "scheduled" && stage !== "finalized") throw new Error('accountDeletion: data.stage must be "scheduled" or "finalized"');
  const date = optionalText("accountDeletion", data.date, "date");
  const cancelUrl = optionalText("accountDeletion", data.cancelUrl, "cancelUrl");
  if (stage === "scheduled" && (!date || !cancelUrl)) throw new Error("accountDeletion: a scheduled deletion needs data.date and data.cancelUrl");
  const t = copyReader("accountDeletion", accountDeletionCopy, options.copy, { ...baseValues(brand), date });

  const blocks: Block[] =
    stage === "scheduled"
      ? [
          heading(t("scheduledHeading")),
          callout("warning", t("scheduledWarning")),
          paragraph(t("scheduledBody")),
          button(t("scheduledButton"), cancelUrl as string),
          finePrint(t("scheduledIgnore")),
        ]
      : [heading(t("finalizedHeading")), paragraph(t("finalizedBody")), finePrint(t("finalizedIgnore"))];

  return renderEmail({
    brand,
    mode: "product",
    kind: "transactional",
    subject: stage === "scheduled" ? t("scheduledSubject") : t("finalizedSubject"),
    preheader: stage === "scheduled" ? t("scheduledWarning") : t("finalizedBody"),
    footerNote: t("footerNote"),
    lang: options.lang,
    dir: options.dir,
    footerCopy: options.footerCopy,
    sender: options.sender,
    allowInsecureUrls: options.allowInsecureUrls,
    blocks,
  });
}
