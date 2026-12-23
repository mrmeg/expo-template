#!/usr/bin/env node
/**
 * Showcase docs generator.
 *
 * The gallery's component, block and template pages say what each thing is for
 * and how to use it. Those words already exist, checked and maintained, in
 * three places:
 *
 *   packages/ui/docs/components/<Family>.md   frontmatter `use-for` / `instead-of`
 *   client/blocks/<id>/README.md              first paragraph + the "Use it" example
 *   client/templates/<id>/README.md           the "Use it" example
 *
 * This copies them into `client/showcase/docs.generated.ts` so the app can show
 * them without a second, hand-typed copy that would drift.
 *
 * Usage:
 *   bun run gen:showcase          # write the file
 *   bun run gen:showcase --check  # exit 1 if the file is stale (CI guard)
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const COMPONENT_DOCS_DIR = join(ROOT, "packages", "ui", "docs", "components");
const BLOCKS_DIR = join(ROOT, "client", "blocks");
const TEMPLATES_DIR = join(ROOT, "client", "templates");
const OUTPUT = join(ROOT, "client", "showcase", "docs.generated.ts");

/** `key: "value"` or `key: [A, B]` from a leading `---` block. */
function readFrontmatter(source) {
  const match = /^---\n([\s\S]*?)\n---/.exec(source);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split("\n")) {
    const pair = /^([a-z-]+):\s*(.*)$/.exec(line);
    if (!pair) continue;
    const [, key, raw] = pair;
    if (raw.startsWith("[")) {
      fields[key] = raw.replace(/^\[|\]$/g, "").split(",").map((part) => part.trim()).filter(Boolean);
    } else {
      fields[key] = raw.replace(/^"|"$/g, "").replace(/\\"/g, "\"");
    }
  }
  return fields;
}

/**
 * Display text: the docs mark code with backticks and wrap paragraphs, and a
 * family doc lists its members in lower case ("a tile; a grid"). The app shows
 * one plain sentence that starts with a capital.
 */
const plain = (text) => {
  const flat = text
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    // A purpose line is a card's one line and a page's heading. Asides
    // ("(@expo/ui)", "(feed entry, grid tile, carousel slide)") are for
    // whoever reads the doc itself.
    .replace(/\s*\([^)]*\)/g, "")
    .trim();
  // A name in code keeps its own case: `window.alert`, not "Window.alert".
  if (text.trimStart().startsWith("`")) return flat;
  return flat.charAt(0).toUpperCase() + flat.slice(1);
};

/** `a; b; c` → parts, ignoring a semicolon inside parentheses. */
function splitParts(text) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth = Math.max(0, depth - 1);
    if (char === ";" && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function collectComponentPurposes() {
  const purposes = {};
  const files = readdirSync(COMPONENT_DOCS_DIR).filter((name) => name.endsWith(".md") && name !== "index.md").sort();

  for (const file of files) {
    const fields = readFrontmatter(readFileSync(join(COMPONENT_DOCS_DIR, file), "utf8"));
    if (!fields || !Array.isArray(fields.components) || typeof fields["use-for"] !== "string") continue;

    const names = fields.components;
    const family = file.replace(/\.md$/, "");
    const doc = `packages/ui/docs/components/${file}`;
    const uses = splitParts(fields["use-for"]);
    const insteads = typeof fields["instead-of"] === "string" ? splitParts(fields["instead-of"]) : [];

    // A family doc that describes each member in turn ("a tile; a grid; …")
    // maps part N to component N. Otherwise the line describes the family's
    // primary component, and its sub-parts (`ItemTitle`, …) get no entry.
    if (uses.length === names.length && names.length > 1) {
      names.forEach((name, index) => {
        purposes[name] = { useFor: plain(uses[index]), doc };
      });
      continue;
    }

    const primary = names.includes(family) ? family : names[0];
    purposes[primary] = {
      useFor: plain(uses[0]),
      ...(insteads.length > 0 ? { insteadOf: plain(insteads[0]) } : {}),
      doc,
    };
  }

  return purposes;
}

/** The `tsx` fence under a README's "Use it" heading. */
const useItExample = (readme) => /## Use it\s+```tsx\n([\s\S]*?)\n```/.exec(readme)?.[1];

/**
 * Unlike a block, a template folder may come without a README (one copied in
 * from elsewhere still registers), and its page then shows only the folder.
 */
function collectTemplateUsage() {
  const usage = {};
  const ids = readdirSync(TEMPLATES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(TEMPLATES_DIR, entry.name, "meta.ts")))
    .map((entry) => entry.name)
    .sort();
  for (const id of ids) {
    const readmePath = join(TEMPLATES_DIR, id, "README.md");
    const code = existsSync(readmePath) ? useItExample(readFileSync(readmePath, "utf8")) : undefined;
    if (code) usage[id] = code;
  }
  return usage;
}

function collectBlockUsage() {
  const usage = {};
  const ids = readdirSync(BLOCKS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(BLOCKS_DIR, entry.name, "meta.ts")))
    .map((entry) => entry.name)
    .sort();

  for (const id of ids) {
    const readmePath = join(BLOCKS_DIR, id, "README.md");
    if (!existsSync(readmePath)) {
      throw new Error(`client/blocks/${id}/README.md is missing: the block page shows its summary and "Use it" example.`);
    }
    const readme = readFileSync(readmePath, "utf8");

    // The paragraph after the title, which the README hard-wraps.
    const paragraphs = readme.split(/\n\s*\n/);
    const titleIndex = paragraphs.findIndex((paragraph) => paragraph.startsWith("# "));
    const summary = titleIndex >= 0 ? paragraphs[titleIndex + 1] : undefined;
    const code = useItExample(readme);
    if (!summary || summary.startsWith("#") || !code) {
      throw new Error(
        `client/blocks/${id}/README.md needs a first paragraph under its title and a \`\`\`tsx example under "## Use it".`,
      );
    }
    usage[id] = { summary: plain(summary), code };
  }

  return usage;
}

function render() {
  const purposes = collectComponentPurposes();
  const usage = collectBlockUsage();
  const templateUsage = collectTemplateUsage();
  return `// AUTO-GENERATED by scripts/generate-showcase-docs.mjs — do not edit by hand.
// Run \`bun run gen:showcase\` after changing a component doc's frontmatter
// (packages/ui/docs/components) or a README in client/blocks or client/templates.

export interface ComponentPurpose {
  /** What the component is for, from the doc's \`use-for\`. */
  useFor: string;
  /** What it replaces, from the doc's \`instead-of\`. */
  insteadOf?: string;
  /** Repo-relative path of the doc. */
  doc: string;
}

export const COMPONENT_PURPOSE: Record<string, ComponentPurpose> = ${JSON.stringify(purposes, null, 2)};

export interface BlockUsage {
  /** The README's opening paragraph. */
  summary: string;
  /** The README's "Use it" example, import line included. */
  code: string;
}

export const BLOCK_USAGE: Record<string, BlockUsage> = ${JSON.stringify(usage, null, 2)};

/** Each template README's "Use it" example, import line included. */
export const TEMPLATE_USAGE: Record<string, string> = ${JSON.stringify(templateUsage, null, 2)};
`;
}

const next = render();

if (process.argv.includes("--check")) {
  const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, "utf8") : "";
  if (current !== next) {
    console.error("client/showcase/docs.generated.ts is stale. Run `bun run gen:showcase`.");
    process.exit(1);
  }
  console.log("client/showcase/docs.generated.ts is up to date.");
} else {
  writeFileSync(OUTPUT, next);
  console.log("Wrote client/showcase/docs.generated.ts");
}
