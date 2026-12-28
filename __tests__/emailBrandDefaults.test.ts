/**
 * @jest-environment node
 *
 * `@mrmeg/email` copies the kit's default colours and scales in, because the
 * package has no dependencies. This fails when the two drift, naming the email
 * value and the kit token it mirrors.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import {
  DEFAULT_EMAIL_COLORS,
  DEFAULT_EMAIL_FONT_SIZES,
  DEFAULT_EMAIL_SPACING,
  contrastRatio,
  defineEmailBrand,
  emailThemeFromKit,
  type EmailColors,
} from "@mrmeg/email";

import { rawThemeColors } from "../packages/ui/src/constants/colors";
import { spacing } from "../packages/ui/src/constants/spacing";
import { deriveBrandColors } from "../scripts/lib/brandColor";

const KIT_TOKEN: Record<keyof EmailColors, keyof (typeof rawThemeColors)["light"]> = {
  page: "surfaceSunken",
  card: "card",
  border: "border",
  heading: "foreground",
  text: "textDim",
  muted: "mutedForeground",
  accent: "primary",
  accentText: "primaryForeground",
  link: "link",
  inset: "muted",
  insetBorder: "borderStrong",
  buttonBorder: "primary",
  highlight: "muted",
  highlightText: "foreground",
  rule: "borderStrong",
};

describe.each(["light", "dark"] as const)("the %s email colours", (scheme) => {
  test.each(Object.entries(KIT_TOKEN) as [keyof EmailColors, keyof (typeof rawThemeColors)["light"]][])(
    "%s equals the kit's %s",
    (emailKey, kitKey) => {
      expect(DEFAULT_EMAIL_COLORS[scheme][emailKey].toUpperCase()).toBe(String(rawThemeColors[scheme][kitKey]).toUpperCase());
    },
  );

  test("cover every email colour", () => {
    expect(Object.keys(DEFAULT_EMAIL_COLORS[scheme]).sort()).toEqual(Object.keys(KIT_TOKEN).sort());
  });
});

test.each(Object.entries(DEFAULT_EMAIL_SPACING))("email spacing %s equals the kit's", (step, value) => {
  expect(spacing[step as keyof typeof spacing]).toBe(value);
});

test.each(Object.entries(DEFAULT_EMAIL_FONT_SIZES))("email type size %s equals StyledText's", (step, value) => {
  // A literal there, which the design-system lint reads the same way.
  const source = fs.readFileSync(path.resolve(__dirname, "../packages/ui/src/components/StyledText.tsx"), "utf8");
  const table = /const FONT_SIZES[^{]*\{([^}]*)\}/.exec(source)?.[1] ?? "";
  expect(Number(new RegExp(`\\b${step}: (\\d+)`).exec(table)?.[1])).toBe(value);
});

describe("emailThemeFromKit", () => {
  test.each([null, undefined, { fonts: { sans: 1 } }, { fonts: { sans: ["Inter"] } }])("never throws for %j", (tokens) => {
    expect(() => emailThemeFromKit(tokens as never)).not.toThrow();
  });

  const define = (...args: Parameters<typeof emailThemeFromKit>) =>
    defineEmailBrand({ name: "Acme", url: "https://acme.example.com", ...emailThemeFromKit(...args) });

  test("every color `init --primary` can write makes a brand", () => {
    for (let r = 0; r < 256; r += 51) {
      for (let g = 0; g < 256; g += 51) {
        for (let b = 0; b < 256; b += 51) {
          const hex = `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
          const colors = deriveBrandColors(hex.toUpperCase());
          expect(() => define({ colors })).not.toThrow();
          expect(() => define({ colors }, { layout: "open", scheme: "dark" })).not.toThrow();
        }
      }
    }
  });

  test.each([
    ["a link too dark for a card, as init once wrote", { dark: { link: "#A66A4B" } }],
    ["text that reads nowhere", { light: { card: "#FFFFFF", muted: "#000000", textDim: "#777777" } }],
    ["surfaces at opposite ends", { light: { card: "#FFFFFF", surfaceSunken: "#000000", muted: "#101010" } }],
    ["colours that are not hex", { light: { primary: "rgb(1, 2, 3)", link: "var(--link)" } }],
  ])("never stops an email for %s", (_label, colors) => {
    expect(() => define({ colors })).not.toThrow();
    expect(() => define({ colors }, { layout: "open" })).not.toThrow();
  });

  test("an open layout's text is fitted to the page it sits on", () => {
    const colors = { light: { card: "#FFFFFF", surfaceSunken: "#CFC7B8", link: "#0F766E" } };
    expect(define({ colors }).colors.light.link).toBe("#0F766E");
    const { link, page } = define({ colors }, { layout: "open" }).colors.light;
    expect(contrastRatio(link, page)).toBeGreaterThanOrEqual(4.5);
  });

  test("a layout the brand already named survives the spread", () => {
    const brand = defineEmailBrand({ name: "Acme", url: "https://acme.example.com", layout: "open", ...emailThemeFromKit({}) });
    expect(brand.layout).toBe("open");
    expect(emailThemeFromKit({})).not.toHaveProperty("scheme");
  });

  test("a dark-only app sends its dark colours to every reader", () => {
    const brand = define({ colors: { light: { primary: "#111111" }, dark: { success: "#22C55E" } } }, { scheme: "dark" });
    expect(brand.colors.light).toEqual(brand.colors.dark);
    expect(brand.callouts.light).toEqual(brand.callouts.dark);
  });

  test("follows colours, corners, spacing and fonts", () => {
    const brand = define({
      colors: { light: { primary: "#7C3AED", primaryForeground: "#FFFFFF", success: "#166534" } },
      shape: { card: { borderRadius: 20 }, button: { borderRadius: 9999 } },
      spacing: { ...spacing, xl: 40 },
      fonts: { sans: "Inter" },
    });
    expect(brand.colors.light.accent).toBe("#7C3AED");
    expect(brand.radius).toMatchObject({ card: 20, button: 40 });
    expect(brand.spacing.xl).toBe(40);
    expect(brand.fonts.sans).toMatch(/^Inter,/);
  });
});
