/**
 * @jest-environment node
 *
 * `@mrmeg/email` copies the kit's default colours in, because the package has no
 * dependencies. This fails when the two drift, naming the email colour and the
 * kit token it mirrors.
 */
import { DEFAULT_EMAIL_COLORS, type EmailColors } from "@mrmeg/email";

import { rawThemeColors } from "../packages/ui/src/constants/colors";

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
