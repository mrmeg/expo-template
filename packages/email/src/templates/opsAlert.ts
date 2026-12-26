import { button, details, finePrint, heading, paragraph, type Block, type DetailRow } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type RenderedEmail } from "../render";
import { baseValues, breakPlaceholders, copyReader, optionalText, outsideLine, requireText, truncate, type TemplateOptions } from "./shared";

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

/** An internal failure alert. Its text comes from errors, so `{{` in it is kept as text. */
export function opsAlert(brand: EmailBrand, data: OpsAlertData, options: TemplateOptions<OpsAlertCopy> = {}): RenderedEmail {
  const service = outsideLine(requireText("opsAlert", data?.service, "service"));
  const summary = outsideLine(requireText("opsAlert", data.summary, "summary"));
  const url = optionalText("opsAlert", data.url, "url");
  const at = optionalText("opsAlert", data.at, "at");
  const environment = optionalText("opsAlert", data.environment, "environment");
  const t = copyReader("opsAlert", opsAlertCopy, options.copy, { ...baseValues(brand), service: truncate(service, 60) });

  const rows: DetailRow[] = [];
  if (environment) rows.push({ label: t("environmentLabel"), value: outsideLine(environment) });
  if (at) rows.push({ label: t("atLabel"), value: outsideLine(at) });
  for (const [index, row] of (data.details ?? []).entries()) {
    rows.push({
      label: outsideLine(requireText("opsAlert", row?.label, `details[${index}].label`)),
      value: breakPlaceholders(String(row.value ?? "")),
    });
  }

  const blocks: Block[] = [heading(t("heading")), paragraph(summary)];
  if (rows.length > 0) blocks.push(details(rows));
  if (url) blocks.push(button(t("button"), url));
  blocks.push(finePrint(t("ignore")));

  return renderEmail({
    brand,
    mode: "product",
    kind: "transactional",
    subject: t("subject"),
    preheader: truncate(summary, 140),
    footerNote: t("footerNote"),
    lang: options.lang,
    dir: options.dir,
    footerCopy: options.footerCopy,
    sender: options.sender,
    allowInsecureUrls: options.allowInsecureUrls,
    blocks,
  });
}
