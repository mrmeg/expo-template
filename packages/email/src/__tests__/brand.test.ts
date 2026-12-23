/**
 * @jest-environment node
 *
 * `defineEmailBrand`: the defaults it fills, the brands it refuses, and the
 * callout tints it derives.
 */
import { CALLOUT_TONES, contrastRatio, defineEmailBrand, DEFAULT_EMAIL_COLORS, MIN_CONTRAST, type EmailBrandInput } from "../index";

const base: EmailBrandInput = { name: "Acme", url: "https://acme.example.com" };

describe("defineEmailBrand defaults", () => {
  test("fills the kit's colours, the radius scale and the font stacks", () => {
    const brand = defineEmailBrand(base);
    expect(brand.colors).toEqual(DEFAULT_EMAIL_COLORS);
    expect(brand.radius).toEqual({ card: 14, inset: 12, button: 10 });
    expect(brand.fonts.sans).toMatch(/^-apple-system,.*sans-serif$/);
    expect(brand.fonts.mono).toMatch(/monospace$/);
    expect(brand.logo).toBeUndefined();
    expect(brand.from).toBeUndefined();
  });

  test("strips a trailing slash from the url", () => {
    expect(defineEmailBrand({ ...base, url: "https://acme.example.com/" }).url).toBe("https://acme.example.com");
  });

  test("names fonts first and keeps the safe fallbacks", () => {
    const brand = defineEmailBrand({ ...base, fonts: { sans: "Inter", mono: "JetBrains Mono" } });
    expect(brand.fonts.sans).toMatch(/^Inter,-apple-system,/);
    expect(brand.fonts.heading).toMatch(/^Inter,/);
    expect(brand.fonts.mono).toMatch(/^'JetBrains Mono',ui-monospace,/);
    expect(() => defineEmailBrand({ ...base, fonts: { sans: "Inter;}body{color:red" } })).toThrow(/fonts\.sans/);
  });

  test("from.name defaults to the brand name, and replyTo to the support address", () => {
    const brand = defineEmailBrand({ ...base, from: { email: "hello@acme.example.com" }, support: { email: "help@acme.example.com" } });
    expect(brand.from).toEqual({ name: "Acme", email: "hello@acme.example.com" });
    expect(brand.replyTo).toBe("help@acme.example.com");
    expect(defineEmailBrand({ ...base, replyTo: "team@acme.example.com", support: { email: "help@acme.example.com" } }).replyTo).toBe(
      "team@acme.example.com",
    );
  });

  test("the logo's alt defaults to the name", () => {
    const brand = defineEmailBrand({ ...base, logo: { url: "https://acme.example.com/logo.png", width: 48, height: 48 } });
    expect(brand.logo).toEqual({ url: "https://acme.example.com/logo.png", width: 48, height: 48, alt: "Acme" });
  });

  test("a radius scales the inner corners with it", () => {
    expect(defineEmailBrand({ ...base, radius: 0 }).radius).toEqual({ card: 0, inset: 0, button: 0 });
    expect(defineEmailBrand({ ...base, radius: 7 }).radius).toEqual({ card: 7, inset: 6, button: 5 });
  });
});

describe("defineEmailBrand refuses", () => {
  test.each([
    ["url over http", { ...base, url: "http://acme.example.com" }, /url must be an absolute https URL/],
    ["a relative url", { ...base, url: "/home" }, /url must be an absolute https URL/],
    ["a localhost url", { ...base, url: "http://localhost:3000" }, /url points at localhost/],
    ["a logo url over http", { ...base, logo: { url: "http://acme.example.com/l.png", width: 48, height: 48 } }, /logo\.url/],
    ["a support url over http", { ...base, support: { url: "http://acme.example.com/help" } }, /support\.url/],
    ["an empty name", { ...base, name: "  " }, /name is empty/],
    ["a name over two lines", { ...base, name: "Acme\nBcc: x@y.z" }, /name must be one line/],
    ["a colour that is not hex", { ...base, colors: { light: { accent: "teal" } } }, /colors\.light\.accent must be a #rgb or #rrggbb colour/],
    ["an unknown colour key", { ...base, colors: { dark: { primary: "#000000" } as never } }, /colors\.dark\.primary is not an email colour/],
    ["a malformed support address", { ...base, support: { email: "not-an-address" } }, /support\.email must be an email address/],
    ["a malformed from address", { ...base, from: { email: "hello" } }, /from\.email/],
    ["a radius over 40", { ...base, radius: 41 }, /radius must be from 0 to 40/],
    ["a logo wider than 600", { ...base, logo: { url: "https://acme.example.com/l.png", width: 601, height: 48 } }, /logo\.width/],
  ])("%s", (_label, input, message) => {
    expect(() => defineEmailBrand(input as EmailBrandInput)).toThrow(message);
  });

  test("accent text under 4.5:1 on the accent, in either scheme", () => {
    expect(() => defineEmailBrand({ ...base, colors: { light: { accent: "#777777", accentText: "#FFFFFF" } } })).toThrow(
      /colors\.light\.accentText \(#FFFFFF\) on colors\.light\.accent \(#777777\) is 4\.48:1/,
    );
    expect(() => defineEmailBrand({ ...base, colors: { dark: { accent: "#E5E5E5", accentText: "#AAAAAA" } } })).toThrow(/colors\.dark\.accentText/);
  });

  test("body or heading text under 4.5:1 on the card", () => {
    expect(() => defineEmailBrand({ ...base, colors: { light: { text: "#999999" } } })).toThrow(/colors\.light\.text .* on colors\.light\.card/);
    expect(() => defineEmailBrand({ ...base, colors: { dark: { heading: "#333333" } } })).toThrow(/colors\.dark\.heading/);
  });

  test.each([
    ["light", "muted", "card", { light: { muted: "#999999" } }],
    ["dark", "muted", "card", { dark: { muted: "#555555" } }],
    ["light", "muted", "page", { light: { page: "#888888" } }],
    ["dark", "muted", "page", { dark: { page: "#5A5A5A", muted: "#C8C8C8" } }],
    ["light", "link", "card", { light: { link: "#5EEAD4" } }],
    ["dark", "link", "card", { dark: { link: "#0F766E" } }],
  ] as const)("%s %s under 4.5:1 on the %s", (scheme, fg, bg, colors) => {
    expect(() => defineEmailBrand({ ...base, colors })).toThrow(new RegExp(`colors\\.${scheme}\\.${fg} \\(#[0-9A-F]{6}\\) on colors\\.${scheme}\\.${bg} `));
  });

  test("the default colours and the README's example brand pass every pair", () => {
    expect(() => defineEmailBrand(base)).not.toThrow();
    expect(() =>
      defineEmailBrand({ ...base, colors: { light: { accent: "#0F766E" }, dark: { accent: "#5EEAD4", accentText: "#042F2E" } } }),
    ).not.toThrow();
  });

  test.each([
    ["heading", { heading: "#767676" }],
    ["text", { text: "#767676" }],
    ["muted", { muted: "#767676", page: "#FFFFFF" }],
  ])("%s that reads on the card but not on the code box and details panel", (name, light) => {
    expect(contrastRatio("#767676", "#FFFFFF")).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(() => defineEmailBrand({ ...base, colors: { light } })).toThrow(new RegExp(`colors\\.light\\.${name} \\(#767676\\) on colors\\.light\\.inset`));
  });

  test("a logo wider than the 520 px card", () => {
    const logo = { url: "https://acme.example.com/l.png", height: 48 };
    expect(() => defineEmailBrand({ ...base, logo: { ...logo, width: 521 } })).toThrow(/logo\.width .*520/);
    expect(defineEmailBrand({ ...base, logo: { ...logo, width: 520 } }).logo?.width).toBe(520);
  });

  test("accepts #rgb and normalizes it", () => {
    expect(defineEmailBrand({ ...base, colors: { light: { accent: "#000" } } }).colors.light.accent).toBe("#000000");
  });
});

describe("callout tints", () => {
  test.each(["light", "dark"] as const)("every tone reads at 4.5:1 in %s, with the default colours", (scheme) => {
    const brand = defineEmailBrand(base);
    for (const tone of CALLOUT_TONES) {
      const colors = brand.callouts[scheme][tone];
      expect(contrastRatio(colors.text, colors.background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(colors.background).not.toBe(brand.colors[scheme].card);
    }
  });

  test("still reads at 4.5:1 with a brand's own colours", () => {
    const brand = defineEmailBrand({
      ...base,
      colors: {
        light: { card: "#FFF8F0", heading: "#3B2F2F", text: "#5A4A42", link: "#9A3412", accent: "#9A3412", accentText: "#FFFFFF" },
        dark: { card: "#1C1917", heading: "#F5F5F4", text: "#D6D3D1", link: "#FDBA74", accent: "#FDBA74", accentText: "#1C1917" },
      },
    });
    for (const scheme of ["light", "dark"] as const) {
      for (const tone of CALLOUT_TONES) {
        const colors = brand.callouts[scheme][tone];
        expect(contrastRatio(colors.text, colors.background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
      }
    }
  });

  test("a link in a callout reads at 4.5:1 too, even one that only just does on the card", () => {
    const brand = defineEmailBrand({ ...base, colors: { light: { link: "#767676" } } });
    for (const tone of CALLOUT_TONES) {
      expect(contrastRatio("#767676", brand.callouts.light[tone].background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });
});
