import fs from "fs";
import path from "path";
import { configureExpoUiI18n, translateText } from "../i18n";

const SRC_ROOT = path.resolve(__dirname, "../..");
const README_PATH = path.resolve(__dirname, "../../../README.md");

function listSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__tests__") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listSourceFiles(full, acc);
    else if (/\.tsx?$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

/**
 * Extracts every literal i18n key passed to `translateText` (or a local
 * wrapper such as `copy(...)`, `t(...)`, or `mediaTime`'s `unit(...)`) in
 * `packages/ui/src`.
 */
function extractUsedKeys(): string[] {
  const keys = new Set<string>();
  const directCall = /\b(?:translateText|copy|t)\(\s*"([a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*)+)"/g;
  const mediaUnitCall = /\bunit\([^,]+,\s*"([a-z][a-zA-Z0-9.]*)",[^,]+,\s*"([a-z][a-zA-Z0-9.]*)"/g;

  for (const file of listSourceFiles(SRC_ROOT)) {
    const text = fs.readFileSync(file, "utf-8");
    // Strip block comments and line comments so doc examples don't count as live keys.
    const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    for (const match of code.matchAll(directCall)) {
      keys.add(match[1]);
    }
    for (const match of code.matchAll(mediaUnitCall)) {
      keys.add(match[1]);
      keys.add(match[2]);
    }
  }

  return Array.from(keys).sort();
}

function extractDocumentedKeys(): Set<string> {
  const readme = fs.readFileSync(README_PATH, "utf-8");
  const sectionStart = readme.indexOf("#### Translation keys");
  if (sectionStart === -1) {
    throw new Error("Could not find '#### Translation keys' section in packages/ui/README.md");
  }
  const rest = readme.slice(sectionStart);
  const nextHeading = rest.indexOf("\n### ");
  const section = nextHeading === -1 ? rest : rest.slice(0, nextHeading);

  const keys = new Set<string>();
  for (const match of section.matchAll(/^\|\s*`([^`]+)`\s*\|/gm)) {
    keys.add(match[1]);
  }
  return keys;
}

describe("expo-ui i18n adapter", () => {
  afterEach(() => {
    configureExpoUiI18n(null);
  });

  it("uses fallback text when no translator is configured", () => {
    expect(translateText("common.submit", "Submit")).toBe("Submit");
  });

  it("uses the configured translator before fallback text", () => {
    configureExpoUiI18n((key) => `translated:${key}`);

    expect(translateText("common.submit", "Submit")).toBe("translated:common.submit");
  });

  it("falls back to the key when no translator is configured", () => {
    expect(translateText("common.submit")).toBe("common.submit");
  });

  it("uses the configured translator with options", () => {
    const translate = jest.fn((key: string, options?: object) => `${key}:${(options as any)?.count}`);

    configureExpoUiI18n(translate);

    expect(translateText("cart.items", undefined, { count: 3 })).toBe("cart.items:3");
    expect(translate).toHaveBeenCalledWith("cart.items", { count: 3 });
  });

  it("uses fallback text when a configured translator returns undefined", () => {
    configureExpoUiI18n(() => undefined);

    expect(translateText("common.submit", "Submit")).toBe("Submit");
  });

  it("uses fallback text when a configured translator echoes the key back (missing i18next key)", () => {
    configureExpoUiI18n((key) => key);

    expect(translateText("sheet.close", "Close")).toBe("Close");
  });

  it("uses fallback text when a configured translator returns an empty string", () => {
    configureExpoUiI18n(() => "");

    expect(translateText("sheet.close", "Close")).toBe("Close");
  });

  it("still returns the key when there is no fallback and the translator returns empty or the key", () => {
    configureExpoUiI18n((key) => key);
    expect(translateText("common.submit")).toBe("common.submit");

    configureExpoUiI18n(() => "");
    expect(translateText("common.submit")).toBe("common.submit");
  });

  it("documents every i18n key used in packages/ui/src in README.md", () => {
    const used = extractUsedKeys();
    const documented = extractDocumentedKeys();

    expect(used.length).toBeGreaterThan(0);
    const missingFromDocs = used.filter((key) => !documented.has(key));
    const extraInDocs = Array.from(documented).filter((key) => !used.includes(key)).sort();

    expect(missingFromDocs).toEqual([]);
    expect(extraInDocs).toEqual([]);
  });
});
