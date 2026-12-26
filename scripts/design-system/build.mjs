#!/usr/bin/env node
/**
 * Build the files of the Claude design system "@mrmeg/expo-ui · System" that
 * the code determines, in the artifact's own layout, ready to publish:
 *
 *   <out>/project/components/bundle.js    every component, as `window.ExpoUI`
 *   <out>/project/components/index.d.ts   their types, one section each
 *   <out>/project/tokens.json             with --live: the artifact's file,
 *                                         `meta` restamped for this build
 *
 * It publishes nothing and never contacts the artifact. With `--live`, a folder
 * the artifact's files were read back into, it also says how each output
 * differs from what is published, and checks the color tokens against the
 * bundle. The rest of a sync is written by hand; docs/design-system-sync.md
 * has the whole procedure.
 *
 * Usage:
 *   bun run design-system:build -- --out <dir> [--live <dir>] [--ref <branch@sha>] [--synced <date>]
 *
 * Not to be confused with scripts/build-design-system-manifest.mjs, which
 * writes the lint plugin's `dist/design-system.json` into the npm package.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { buildBundle, bundleHeader, loadBundle, MAX_BUNDLE_BYTES, UNSAFE_SEQUENCES } from "./bundle.mjs";
import { checkTokens, serializeTokens, stampTokens } from "./tokens.mjs";
import { buildTypes, componentSources, splitSections } from "./types.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");

const USAGE = `
Usage:
  bun run design-system:build -- --out <dir> [options]

Builds the code-determined files of the Claude design system from packages/ui
into <dir>/project/…, the layout the artifact stores them in. Publishes nothing.

Options:
  --out <dir>          Where to write. Required
  --live <dir>         A folder holding the artifact's files as read back from it
                       (<dir>/project/tokens.json, <dir>/project/components/…).
                       Compares each output with it, checks its tokens.json
                       against the bundle and writes that file restamped
  --ref <branch@sha>   The commit the build describes. Default: the current
                       branch and HEAD
  --synced <date>      The date tokens.json records, YYYY-MM-DD. Default: today
  -h, --help           Usage info

The whole sync: docs/design-system-sync.md
`;

function fail(message) {
  console.error(`design-system:build: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const options = {};
  const valued = new Set(["--out", "--live", "--ref", "--synced"]);
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "-h" || arg === "--help") {
      console.log(USAGE);
      process.exit(0);
    }
    if (!valued.has(arg)) fail(`unknown argument "${arg}"\n${USAGE}`);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) fail(`${arg} needs a value\n${USAGE}`);
    options[arg.slice(2)] = value;
    index += 1;
  }
  if (!options.out) fail(`--out <dir> is required\n${USAGE}`);
  return options;
}

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

/** `dev@40b097cd`: the branch and the commit the artifact will say it was built from. */
function resolveRef(given) {
  if (given !== undefined) {
    if (!/^[\w.+/-]+@[0-9a-f]{7,40}$/.test(given)) fail(`--ref must look like dev@40b097cd, not "${given}"`);
    return given;
  }
  let branch;
  let sha;
  try {
    branch = git("rev-parse", "--abbrev-ref", "HEAD");
    sha = git("rev-parse", "--short=8", "HEAD");
  } catch {
    fail("cannot read the current commit from git; pass --ref <branch@sha>");
  }
  if (branch === "HEAD") fail(`HEAD is detached, so the branch is unknown; pass --ref <branch>@${sha}`);
  return `${branch}@${sha}`;
}

/** What the build reads. A change here that is not committed is not in the ref. */
const INPUTS = ["packages/ui", "client/icons.generated.ts", "scripts/design-system"];

function uncommittedInputs() {
  try {
    return git("status", "--porcelain", "--", ...INPUTS).split("\n").filter(Boolean).length;
  } catch {
    return 0;
  }
}

function today() {
  const now = new Date();
  const pad = (number) => String(number).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const bytes = (text) => Buffer.byteLength(text);
/** A path as the reader can use it: from here when it is below here, else whole. */
const shown = (path) => {
  const fromHere = relative(process.cwd(), path);
  return fromHere.startsWith("..") ? path : fromHere || ".";
};
const list = (names, limit = 12) => (names.length > limit ? `${names.slice(0, limit).join(", ")} and ${names.length - limit} more` : names.join(", "));

/** How a built bundle differs from the published one, in terms of what a card can reach. */
function compareBundles(built, live, builtExports) {
  if (built === live) return "identical";
  const notes = [`${bytes(live)} bytes published, ${bytes(built)} built`];
  let liveExports;
  try {
    liveExports = Object.keys(loadBundle(live, root));
  } catch (error) {
    return `${notes[0]}; the published bundle does not load here (${error.message})`;
  }
  const added = builtExports.filter((name) => !liveExports.includes(name)).sort();
  const removed = liveExports.filter((name) => !builtExports.includes(name)).sort();
  notes.push(added.length || removed.length ? `exports ${liveExports.length} to ${builtExports.length}` : `the same ${builtExports.length} exports`);
  if (added.length) notes.push(`added ${list(added)}`);
  if (removed.length) notes.push(`removed ${list(removed)}`);
  if (built.split("\n", 1)[0] !== live.split("\n", 1)[0]) notes.push("the @ds-bundle header differs");
  return notes.join("; ");
}

/** Which sections of the types changed: the components whose README may need a new line. */
function compareTypes(built, live) {
  if (built === live) return "identical";
  const [builtSections, liveSections] = [splitSections(built), splitSections(live)];
  const changed = [...builtSections.keys()].filter((name) => liveSections.has(name) && liveSections.get(name) !== builtSections.get(name));
  const added = [...builtSections.keys()].filter((name) => !liveSections.has(name));
  const removed = [...liveSections.keys()].filter((name) => !builtSections.has(name));
  const notes = [];
  if (changed.length) notes.push(`changed ${list(changed, 50)}`);
  if (added.length) notes.push(`added ${list(added, 50)}`);
  if (removed.length) notes.push(`removed ${list(removed, 50)}`);
  return notes.length ? notes.join("; ") : "only the first line (commit and version) differs";
}

function compareTokens(built, live) {
  if (built === live) return "identical";
  const [builtMeta, liveMeta] = [JSON.parse(built).meta, JSON.parse(live).meta ?? {}];
  const changed = ["ref", "version", "synced"]
    .filter((key) => builtMeta[key] !== liveMeta[key])
    .map((key) => `${key} ${liveMeta[key] ?? "unset"} to ${builtMeta[key]}`);
  if (JSON.stringify(builtMeta.components) !== JSON.stringify(liveMeta.components)) changed.push("components");
  return changed.length ? `meta restamped: ${changed.join(", ")}` : "the same values, written differently (the published file is not two-space JSON)";
}

const options = parseArgs(process.argv.slice(2));
const outDir = resolve(options.out);
const liveDir = options.live === undefined ? undefined : resolve(options.live);
if (liveDir && !existsSync(join(liveDir, "project"))) fail(`--live ${options.live} has no project/ folder`);
if (liveDir === outDir) fail("--out and --live are the same folder; the build would overwrite the read-back");
const synced = options.synced ?? today();
if (!/^\d{4}-\d{2}-\d{2}$/.test(synced)) fail(`--synced must be YYYY-MM-DD, not "${synced}"`);

const ref = resolveRef(options.ref);
const sha = ref.slice(ref.lastIndexOf("@") + 1);
const { version } = JSON.parse(readFileSync(join(root, "packages", "ui", "package.json"), "utf8"));
const components = JSON.parse(readFileSync(join(here, "components.json"), "utf8"));

const failures = [];
const warnings = [];
const dirty = uncommittedInputs();
if (dirty > 0) warnings.push(`${dirty} uncommitted change${dirty === 1 ? "" : "s"} under ${INPUTS.join(", ")}: ${ref} does not describe this build`);

/**
 * A build that cannot finish says why in one line: the errors thrown under here
 * name the file to fix (a declaration the types excerpt, a module esbuild
 * cannot find, a token aliasing one that is gone).
 */
const attempt = async (what, step) => {
  try {
    return await step();
  } catch (error) {
    fail(`${what}: ${error.message}`);
  }
};

// ── bundle.js ──
const bundle = await attempt("bundle.js", () => buildBundle({ root, components }));
const ui = await attempt("bundle.js", () => loadBundle(bundle, root));
const exportNames = Object.keys(ui);
if (bundle.split("\n", 1)[0] !== bundleHeader(components)) failures.push("bundle.js does not start with its @ds-bundle header");
if (bytes(bundle) > MAX_BUNDLE_BYTES) failures.push(`bundle.js is ${bytes(bundle)} bytes; the Design System type takes ${MAX_BUNDLE_BYTES} at most`);
for (const sequence of UNSAFE_SEQUENCES) {
  if (bundle.includes(sequence)) failures.push(`bundle.js contains a literal ${sequence}, which the page cannot inline`);
}
const notExported = components.filter((name) => !exportNames.includes(name));
if (notExported.length) failures.push(`components.json names ${list(notExported)}, which the bundle does not export`);

// ── index.d.ts ──
const types = await attempt("index.d.ts", () => buildTypes({ root, components, sha, version }));

// ── tokens.json ──
const livePath = (file) => join(liveDir, "project", file);
const readLive = (file) => (liveDir && existsSync(livePath(file)) ? readFileSync(livePath(file), "utf8") : undefined);
const liveTokens = readLive("tokens.json");
let tokens;
let tokenCheck;
if (liveTokens !== undefined) {
  const parsed = await attempt("tokens.json", () => JSON.parse(liveTokens));
  tokenCheck = await attempt("tokens.json", () => checkTokens(parsed, ui));
  tokens = serializeTokens(stampTokens(parsed, { ref, version, synced, components: componentSources(root, components) }));
  if (tokenCheck.problems.length) failures.push(`tokens.json disagrees with the bundle in ${tokenCheck.problems.length} place${tokenCheck.problems.length === 1 ? "" : "s"}; edit ${shown(join(outDir, "project", "tokens.json"))} by hand`);
}

const outputs = [
  ["components/bundle.js", bundle, `${bytes(bundle)} bytes, ${exportNames.length} exports, ${UNSAFE_SEQUENCES.map((sequence) => `has ${sequence} ${bundle.includes(sequence)}`).join(", ")}`],
  ["components/index.d.ts", types, `${bytes(types)} bytes, ${splitSections(types).size} sections`],
];
if (tokens !== undefined) {
  const skipped = tokenCheck.unchecked.length ? `, ${tokenCheck.unchecked.length} not in the bundle's colors (${list(tokenCheck.unchecked)})` : "";
  outputs.push(["tokens.json", tokens, `${tokenCheck.checked} color values checked against the bundle, ${tokenCheck.problems.length} differ${skipped}`]);
}

console.log(`design-system:build: ${ref}, @mrmeg/expo-ui ${version}`);
const width = Math.max(...outputs.map(([file]) => file.length));
for (const [file, text, summary] of outputs) {
  const path = join(outDir, "project", file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  console.log(`  ${file.padEnd(width)}  ${summary}`);
}
console.log(`written under ${shown(join(outDir, "project"))}`);
for (const problem of tokenCheck?.problems ?? []) console.log(`  tokens.json: ${problem}`);

if (liveDir) {
  const compare = { "components/bundle.js": (built, live) => compareBundles(built, live, exportNames), "components/index.d.ts": compareTypes, "tokens.json": compareTokens };
  console.log(`\nagainst the artifact as read back to ${shown(liveDir)}:`);
  for (const [file, text] of outputs) {
    const live = readLive(file);
    console.log(`  ${file.padEnd(width)}  ${live === undefined ? "not in the read-back" : compare[file](text, live)}`);
  }
  if (liveTokens === undefined) console.log("  tokens.json is not in the read-back, so the color tokens were not checked");
}

console.log(`
still by hand: tokens.json values and usage notes${liveDir ? "" : " (pass --live to check them and get the file restamped)"}, each changed
component's preview.html and README.md, the brand book README.md, and lastChange in
design-system.json. Nothing was published. See docs/design-system-sync.md.`);

for (const warning of warnings) console.error(`design-system:build: warning: ${warning}`);
if (failures.length) {
  for (const failure of failures) console.error(`design-system:build: ${failure}`);
  process.exit(1);
}
