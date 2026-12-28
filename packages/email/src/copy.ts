/**
 * "Copy code" links. Email runs no scripts, so the button is on the app's own
 * page and the code travels in the fragment, which no server receives.
 */
import type { EmailBrand } from "./brand";

// The page enforces the same rule: a capital, and only capitals, digits and
// hyphens, so the brand's domain never shows a stranger's sentence or a shell
// command to copy, and a sign-in code (digits alone) never goes into a URL.
const COPYABLE_CODE = /^(?=[0-9-]*[A-Z])(?!(?:[^0-9]*[0-9]){9})[A-Z0-9][A-Z0-9-]{2,30}[A-Z0-9]$/;

/**
 * The "Copy code" link for a coupon or join code, or undefined when the brand has
 * no `copyPage` or the value is not one: `paragraph(link("Copy code", url))`.
 */
export function copyCodeUrl(brand: EmailBrand, value: string): string | undefined {
  return brand.copyPage && COPYABLE_CODE.test(value) ? `${brand.copyPage}#code=${value}` : undefined;
}
