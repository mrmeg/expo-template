#!/usr/bin/env node
/**
 * Generate `packages/email/llms-full.md`: `LLM_USAGE.md` (setup, where things
 * are, rules), then `README.md` (the reference). Nothing is written only there,
 * so there is no third description of the package to drift.
 *
 * Usage:
 *   node scripts/build-email-docs.mjs           # via `bun run docs:email`
 *   node scripts/build-email-docs.mjs --check   # via `bun run docs:email:check`; writes nothing
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const dir = join(resolve(dirname(fileURLToPath(import.meta.url)), ".."), "packages/email");
const read = (file) => readFile(join(dir, file), "utf8");

const output = [
  "<!-- Generated from LLM_USAGE.md and README.md by `bun run docs:email`. Edit those. -->",
  "",
  (await read("LLM_USAGE.md")).trim(),
  "",
  (await read("README.md")).trim(),
  "",
].join("\n");

if (process.argv.includes("--check")) {
  if ((await read("llms-full.md").catch(() => "")) !== output) {
    console.error("docs:email: packages/email/llms-full.md is stale; run `bun run docs:email`.");
    process.exit(1);
  }
  console.log("docs:email: packages/email/llms-full.md is up to date.");
} else {
  await writeFile(join(dir, "llms-full.md"), output);
  console.log("docs:email: wrote packages/email/llms-full.md.");
}
