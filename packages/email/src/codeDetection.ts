/**
 * iOS offers a code from Mail when it is the email's only run of digits, so a
 * digit in the brand's own words competes with it.
 */
import type { EmailBrand } from "./brand";

/** One line per brand field that puts other digits in a code email; empty when none does. */
export function codeDetectionWarnings(brand: EmailBrand): string[] {
  // The footer shows these; the postal address already stays out of a code email.
  const shown = [
    ["name", brand.name],
    ["legalName", brand.legalName],
    ["support.email", brand.support?.email],
    ["support.url", brand.support?.url],
    ["url", brand.url],
  ] as const;
  return shown
    .filter(([, value]) => value !== undefined && /\d/.test(value))
    .map(([field, value]) => `${field} (${JSON.stringify(value)}) has a digit, so iOS may not offer the code from a code email for one-tap fill`);
}
