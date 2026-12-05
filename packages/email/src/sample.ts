import { defineEmailBrand } from "./brand";

/**
 * "Acme": the brand the preview CLI uses without `--brand`, and a stand-in for
 * tests. Its domain is reserved for examples; it has no logo, so the header shows
 * the name.
 */
export const sampleBrand = defineEmailBrand({
  name: "Acme",
  url: "https://acme.example.com",
  from: { email: "hello@acme.example.com" },
  support: { email: "support@acme.example.com" },
  legalName: "Acme Inc.",
  address: "1 Example Street, Springfield",
});
