/**
 * @jest-environment node
 *
 * The parts of `bun run fonts:web` that decide what a browser downloads. Cutting the
 * fonts itself needs `uvx`, so it is not run here.
 */
import { inRange, renderModule, toUnicodeRange } from "../build-web-fonts";

describe("toUnicodeRange", () => {
  it("joins neighbours and claims nothing in between", () => {
    const range = toUnicodeRange([0x100, 0x101, 0x102, 0x2190, 0x1f600]);

    expect(range).toBe("U+0100-0102,U+2190,U+1F600");
    expect([0xff, 0x100, 0x102, 0x103, 0x2190, 0x1f600].map((codePoint) => inRange(range, codePoint))).toEqual([
      false, true, true, false, true, true,
    ]);
  });
});

describe("renderModule", () => {
  const text = renderModule({
    faces: [
      { family: "Brand_400Regular", files: [{ url: "/fonts/b/r-latin.woff2", range: "U+0-FF" }, { url: "/fonts/b/r-ext.woff2", range: "U+100" }] },
      { family: "Brand_700Bold", files: [{ url: "/fonts/b/b-latin.woff2", range: "U+0-FF" }] },
    ],
    display: "optional",
    preload: ["Brand_400Regular"],
    command: "bun run fonts:web",
  });

  it("writes a rule for every file and preloads only the latin file of the named faces", () => {
    expect(text.match(/@font-face/g)).toHaveLength(3);
    expect(text.match(/font-display:optional/g)).toHaveLength(3);
    expect(text.slice(text.indexOf("brandFontPreloads")).match(/\/fonts\/[\w/.-]+/g)).toEqual(["/fonts/b/r-latin.woff2"]);
  });
});
