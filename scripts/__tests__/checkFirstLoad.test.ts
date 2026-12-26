import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { fontPreloads, measureChunks, measureFonts, scriptSources } from "../check-first-load";

describe("scriptSources", () => {
  it("lists same-origin script URLs once, in document order, and skips inline and external ones", () => {
    const html = [
      '<link rel="preload" href="/_expo/static/js/web/preloaded.js" as="script"/>',
      '<script defer="" src="/_expo/static/js/web/entry.js"></script>',
      "<script>inline()</script>",
      '<script src="https://cdn.example.com/x.js"></script>',
      '<script defer src="/_expo/static/js/web/route.js"></script>',
      '<script src="/_expo/static/js/web/entry.js"></script>',
    ].join("");

    expect(scriptSources(html)).toEqual(["/_expo/static/js/web/entry.js", "/_expo/static/js/web/route.js"]);
  });
});

describe("measureChunks", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "first-load-"));
    mkdirSync(path.join(dir, "js"));
    writeFileSync(path.join(dir, "js/a.js"), "0123456789");
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("reads the raw size and the brotli sibling", () => {
    writeFileSync(path.join(dir, "js/a.js.br"), "012");

    expect(measureChunks(dir, ["/js/a.js"])).toEqual([{ src: "/js/a.js", raw: 10, brotli: 3 }]);
  });

  it("counts a file too small to precompress at its raw size", () => {
    expect(measureChunks(dir, ["/js/a.js"])).toEqual([{ src: "/js/a.js", raw: 10, brotli: 10 }]);
  });

  it("fails loudly when the export was not precompressed", () => {
    writeFileSync(path.join(dir, "js/big.js"), "x".repeat(2048));

    expect(() => measureChunks(dir, ["/js/big.js"])).toThrow("bun run build");
  });
});

describe("fontPreloads", () => {
  it("finds the preloads this app and expo-font write, once each, and no other link", () => {
    const html = [
      '<link rel="preload" href="/_expo/static/js/web/entry.js" as="script"/>',
      '<link rel="preload" href="/fonts/a.woff2" as="font" type="font/woff2" crossorigin="anonymous"/>',
      '<link rel="preload" href="/assets/b.ttf" as="font" crossorigin=""/>',
      '<link as="font" crossorigin="" href="/fonts/c.woff2" rel="preload"/>',
      '<link rel="preload" href="/fonts/a.woff2" as="font"/>',
      '<link rel="stylesheet" href="/fonts/d.css"/>',
    ].join("");

    expect(fontPreloads(html)).toEqual(["/fonts/a.woff2", "/assets/b.ttf", "/fonts/c.woff2"]);
  });
});

describe("fontPreloads, other spellings", () => {
  it("reads any quoting, drops queries, and leaves other hosts out", () => {
    const html = [
      "<link rel=preload as=font href=/bare.woff2>",
      "<LINK REL='preload' AS='font' HREF='/single.woff2?v=2'>",
      '<link rel="preload" as="font" href="//cdn.example.com/x.woff2">',
      '<link rel="preload" as="font" href="https://cdn.example.com/y.woff2">',
      '<link rel="preload" as="image" href="/z.png">',
    ].join("");

    expect(fontPreloads(html)).toEqual(["/bare.woff2", "/single.woff2"]);
  });
});

describe("measureFonts", () => {
  it("counts a TTF at its brotli size and a WOFF2 at its own", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "fonts-"));
    writeFileSync(path.join(dir, "a.ttf"), "0123456789");
    writeFileSync(path.join(dir, "a.ttf.br"), "012");
    writeFileSync(path.join(dir, "b.woff2"), "01234");

    expect(measureFonts(dir, ["/a.ttf", "/b.woff2"]).map(({ bytes }) => bytes)).toEqual([3, 5]);
    rmSync(dir, { recursive: true, force: true });
  });
});
