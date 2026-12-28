import { button, details, finePrint, heading, paragraph, type Block, type DetailRow } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type RenderedEmail } from "../render";
import { baseValues, breakPlaceholders, copyReader, optionalText, requireText, type TemplateOptions } from "./shared";

/** One line of the order: what, how many, and the amount, formatted by the caller. */
export interface ReceiptItem {
  label: string;
  amount: string;
  quantity?: number | string;
}

export interface ReceiptData {
  /** The order's lines: item, quantity, amount. */
  items: readonly ReceiptItem[];
  /** Rows after the items, such as tax, shipping or a discount. */
  rows?: readonly { label: string; value: string }[];
  /** The total, formatted (`$142.56`). */
  total: string;
  /** The full receipt or invoice. */
  url: string;
  /** Order, ticket or invoice number. */
  reference?: string;
  /** When it was paid, formatted. */
  date?: string;
  /** "Visa ending 4242". */
  paymentMethod?: string;
}

export const receiptCopy = {
  subject: "Your {product} receipt",
  heading: "Your receipt",
  body: "Thanks for your purchase. Here's what you paid for.",
  reference: "Order {reference}",
  date: "Paid {date}",
  paymentMethod: "{paymentMethod}",
  totalLabel: "Total",
  button: "View receipt",
  ignore: "Nothing else is needed; keep this email for your records. If something looks wrong, contact {product} support.",
  preheader: "Your {product} receipt for {total}.",
  footerNote: "You're getting this because you bought something from {product}.",
};

export type ReceiptCopy = typeof receiptCopy;

export const receiptSample: ReceiptData = {
  reference: "A-1042",
  date: "5 December 2026",
  paymentMethod: "Visa ending 4242",
  items: [
    { label: "Pro plan, yearly", quantity: 1, amount: "$96.00" },
    { label: "Extra seats", quantity: 3, amount: "$36.00" },
  ],
  rows: [{ label: "Tax", value: "$10.56" }],
  total: "$142.56",
  url: "https://acme.example.com/billing/receipts/A-1042",
};

/** A purchase, ticket order or invoice. */
export function receipt(brand: EmailBrand, data: ReceiptData, options: TemplateOptions<ReceiptCopy> = {}): RenderedEmail {
  if (!Array.isArray(data?.items) || data.items.length === 0) throw new Error("receipt: data.items needs at least one line");
  // Free text from the order (a product called "Mug {{limited}}"): a "{{" is kept as text.
  const text = (value: string): string => breakPlaceholders(value);
  const optional = (value: string | undefined): string | undefined => (value === undefined ? undefined : text(value));
  const total = text(requireText("receipt", data.total, "total"));
  const url = requireText("receipt", data.url, "url");
  const reference = optional(optionalText("receipt", data.reference, "reference"));
  const date = optional(optionalText("receipt", data.date, "date"));
  const paymentMethod = optional(optionalText("receipt", data.paymentMethod, "paymentMethod"));
  const t = copyReader("receipt", receiptCopy, options.copy, { ...baseValues(brand), total, reference, date, paymentMethod });

  const rows: DetailRow[] = data.items.map((item, index) => {
    const label = text(requireText("receipt", item?.label, `items[${index}].label`));
    const value = text(requireText("receipt", item.amount, `items[${index}].amount`));
    if (item.quantity === undefined) return { label, value };
    return { label, value, quantity: typeof item.quantity === "string" ? text(item.quantity) : item.quantity };
  });
  for (const [index, row] of (data.rows ?? []).entries()) {
    rows.push({
      label: text(requireText("receipt", row?.label, `rows[${index}].label`)),
      value: text(requireText("receipt", row.value, `rows[${index}].value`)),
    });
  }

  const meta = [reference ? t("reference") : undefined, date ? t("date") : undefined, paymentMethod ? t("paymentMethod") : undefined].filter(
    (part): part is string => part !== undefined,
  );
  const blocks: Block[] = [heading(t("heading")), paragraph(t("body"))];
  if (meta.length > 0) blocks.push(finePrint(meta.join(" · ")));
  blocks.push(details(rows, { label: t("totalLabel"), value: total }), button(t("button"), url), finePrint(t("ignore")));

  return renderEmail({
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
    blocks,
  });
}
