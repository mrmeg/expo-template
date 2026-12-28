import { button, details, finePrint, heading, paragraph, type Block, type DetailRow } from "../blocks";
import type { EmailBrand } from "../brand";
import type { RenderedEmail } from "../render";
import { renderTemplate } from "../renderTemplate";
import { truncate } from "../text";
import { assertHttpsUrl } from "../validate";
import { anyText, baseValues, copyReader, outsideLine, type TemplateOptions } from "./shared";

export interface OpsAlertData {
  /** The service, job or function that failed. */
  service: string;
  /** What failed, in a sentence or an error message. */
  summary: string;
  /** Anything else worth seeing first: ids, counts, the last error. */
  details?: readonly DetailRow[];
  /** Logs, the dashboard, the failing run. */
  url?: string;
  /** When it happened, formatted. */
  at?: string;
  /** `production`, `staging`. */
  environment?: string;
}

export const opsAlertCopy = {
  subject: "{product} alert: {service} failed",
  heading: "{service} failed",
  serviceMissing: "A service",
  detailLabel: "Detail",
  summaryMissing: "No error message was given.",
  linkLabel: "Link",
  atLabel: "When",
  environmentLabel: "Environment",
  button: "View details",
  ignore: "This alert was sent automatically. Ignoring it changes nothing in {service}.",
  footerNote: "You're getting this because this address receives {product} alerts.",
};

export type OpsAlertCopy = typeof opsAlertCopy;

export const opsAlertSample: OpsAlertData = {
  service: "billing-webhook",
  summary: "Stripe webhook signature checks are failing, so payments are not being recorded.",
  environment: "production",
  at: "5 Dec 2026, 14:32 UTC",
  details: [
    { label: "Endpoint", value: "/api/billing/webhook" },
    { label: "Failed events", value: "12 in the last 5 minutes" },
    { label: "Last error", value: "No signatures found matching the expected signature for payload" },
  ],
  url: "https://acme.example.com/admin/logs?service=billing-webhook",
};

function canBeButton(url: string, allowInsecureUrls: boolean): boolean {
  try {
    assertHttpsUrl(url, "opsAlert: data.url", { allowInsecureUrls });
    return true;
  } catch {
    return false;
  }
}

/**
 * An internal failure alert. It must arrive whatever the failure looks like, so a long
 * error is cut, an empty one gets stand-in words and a link no button can carry is shown as text.
 */
export function opsAlert(brand: EmailBrand, data: OpsAlertData, options: TemplateOptions<OpsAlertCopy> = {}): RenderedEmail {
  const named = outsideLine(anyText(data?.service));
  const service = named || copyReader("opsAlert", opsAlertCopy, options.copy, baseValues(brand))("serviceMissing");
  const reported = outsideLine(anyText(data?.summary));
  const url = anyText(data?.url).trim() || undefined;
  const at = anyText(data?.at).trim() || undefined;
  const environment = anyText(data?.environment).trim() || undefined;
  const t = copyReader("opsAlert", opsAlertCopy, options.copy, { ...baseValues(brand), service: truncate(service, 60) });
  const summary = reported || t("summaryMissing");

  const rows: DetailRow[] = [];
  if (environment) rows.push({ label: t("environmentLabel"), value: outsideLine(environment) });
  if (at) rows.push({ label: t("atLabel"), value: outsideLine(at) });
  for (const row of Array.isArray(data?.details) ? data.details.slice(0, 501) : []) {
    rows.push({
      label: outsideLine(anyText(row?.label)) || t("detailLabel"),
      value: anyText(row?.value),
      // Ids and errors get pasted into a search.
      copyable: true,
    });
  }

  const opens = url !== undefined && canBeButton(url, options.allowInsecureUrls === true);
  if (url && !opens) rows.push({ label: t("linkLabel"), value: outsideLine(url) });

  const blocks: Block[] = [heading(t("heading")), paragraph(summary)];
  if (rows.length > 0) blocks.push(details(rows));
  if (url && opens) blocks.push(button(t("button"), url));
  blocks.push(finePrint(t("ignore")));

  return renderTemplate(brand, options, {
    subject: t("subject"),
    preheader: truncate(summary, 140),
    footerNote: t("footerNote"),
    blocks,
  });
}
