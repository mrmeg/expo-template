import * as fs from "node:fs";
import * as path from "node:path";

import { contrastRatio, deriveBrandColors, parseHexColor, writeBrandColors } from "../lib/brandColor";

const PAGE = { light: "#FFFFFF", dark: "#0A0A0A" } as const;
const CARD = { light: "#FFFFFF", dark: "#171717" } as const;

describe("parseHexColor", () => {
  it("reads short, bare and lower-case hex, and nothing else", () => {
    expect(parseHexColor(" #abc ")).toBe("#AABBCC");
    expect(parseHexColor("8a3b12")).toBe("#8A3B12");
    for (const wrong of ["", "red", "#12", "#12345", "#1234567", "rgb(1,2,3)"]) expect(parseHexColor(wrong)).toBeNull();
  });
});

describe("contrastRatio", () => {
  it("is WCAG's", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
  });
});

describe("deriveBrandColors", () => {
  it("keeps a color that already reads", () => {
    expect(deriveBrandColors("#8A3B12").light.primary).toBe("#8A3B12");
  });

  it.each(["#000000", "#FFFFFF", "#FFD60A", "#8A3B12", "#0B3D2E", "#777777", "#E5484D", "#1E3A8A", "#C6F432"])(
    "%s: the label reads on the button, the button on the page, the link on the page",
    (color) => {
      const schemes = deriveBrandColors(color);
      for (const name of ["light", "dark"] as const) {
        const { primary, primaryForeground, accent, accentForeground, link } = schemes[name];
        expect(contrastRatio(primary, primaryForeground)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(accent, accentForeground)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(primary, PAGE[name])).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(link, PAGE[name])).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(link, CARD[name])).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});

describe("writeBrandColors", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../../shared/config/brandTheme.ts"), "utf8");

  it("fills the file in, and again over an earlier color", () => {
    const once = writeBrandColors(source, "#8A3B12");
    expect(once).toContain("primary: \"#8A3B12\"");
    const twice = writeBrandColors(once, "#0B3D2E");
    expect(twice).toContain("primary: \"#0B3D2E\"");
    expect(twice).not.toContain("primary: \"#8A3B12\"");
    expect(twice.match(/export const brandColors/g)).toHaveLength(1);
  });

  it("says so when the file has nothing to fill in", () => {
    expect(() => writeBrandColors("export {};", "#8A3B12")).toThrow(/brandColors/);
  });
});
