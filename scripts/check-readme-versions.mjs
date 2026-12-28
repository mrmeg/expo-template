#!/usr/bin/env node

/**
 * Docs claim guard: versions, counts, the package list and the docs index.
 *
 * `README.md`, `AGENTS.md` and `llms.txt` name the stack in prose ("Expo SDK
 * 57", "React Native 0.86", "Jest 29", …), count what the template ships ("17
 * screen templates") and list the workspace packages. Each of those has
 * silently drifted behind the code before, which costs real debugging time for
 * anyone starting a project from this template, and makes the first screen of
 * the repo say something untrue.
 *
 * This check re-derives every claim it can and asserts the prose agrees:
 *
 * - Versions from `package.json`, at the significance the docs actually claim
 *   (the expo major, not the full `~57.0.8` pin), so routine patch bumps never
 *   require a docs edit.
 * - Counts from the folders the generated registries are built from: one doc
 *   per component family, one folder per screen template and per block.
 * - Package names from `scripts/lib/workspacePackages.mjs`: `README.md` and
 *   `llms.txt` must name every workspace package.
 * - The docs index: `README.md` and `AGENTS.md` must link every `docs/*.md`.
 * - The upgrade guide: `docs/upgrading.md` must name the committed `expo-ui` and
 *   `expo-metro` as current, since other repos follow it unattended.
 *
 * Whether npm has a package cannot be checked offline; `packages:drift-check`
 * fails when a doc still calls a published package unpublished.
 *
 * Usage:
 *   node scripts/check-readme-versions.mjs      # via `bun run docs:versions:check`
 *
 * Exit code: 0 when every claim matches, 1 with every mismatch listed.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import semver from "semver";
import { PACKAGE_KEYS, readManifest } from "./lib/workspacePackages.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

/** The docs whose claims are checked. A `required` claim must appear in the first. */
const DOCS = ["README.md", "AGENTS.md", "llms.txt"].map((name) => ({
  name,
  text: readFileSync(join(root, name), "utf8"),
}));

/** The docs that must name every workspace package. */
const PACKAGE_LIST_DOCS = ["README.md", "llms.txt"];

/** The docs whose index must link every file under `docs/`. */
const DOC_INDEX_DOCS = ["README.md", "AGENTS.md"];

/** Resolve a declared dependency range to a concrete SemVer. */
function resolve(name) {
  const range =
    manifest.dependencies?.[name] ?? manifest.devDependencies?.[name];
  if (!range) {
    throw new Error(`${name} is not a dependency of package.json`);
  }
  const version = semver.coerce(range);
  if (!version) {
    throw new Error(`Cannot parse a version out of ${name}@${range}`);
  }
  return version;
}

const major = (name) => String(resolve(name).major);
const majorMinor = (name) => {
  const v = resolve(name);
  return `${v.major}.${v.minor}`;
};

/** Sub-folders of `dir` that hold a `meta.ts`: what the registry generators collect. */
function countMetaFolders(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).filter(
    (entry) => entry.isDirectory() && existsSync(join(root, dir, entry.name, "meta.ts")),
  ).length;
}

/** One doc per component family, written by `bun run docs:ui`; `index.md` lists them. */
function countComponentFamilies() {
  return readdirSync(join(root, "packages/ui/docs/components")).filter(
    (name) => name.endsWith(".md") && name !== "index.md",
  ).length;
}

/**
 * Each claim is a prose pattern plus the value the code says it should be.
 * `required` claims must appear at least once in README.md, which is expected
 * to state the SDK and RN version it targets. `source` is what a mismatch
 * message names.
 */
const CLAIMS = [
  {
    label: "Expo SDK major",
    source: "package.json pins expo at",
    pattern: /Expo SDK (\d+)/g,
    expected: () => major("expo"),
    required: true,
  },
  {
    label: "React Native minor",
    source: "package.json pins react-native at",
    // "React Native Web 0.21" and "React Native `Animated`" don't match:
    // a digit has to follow the name directly.
    pattern: /(?:React Native|RN) (\d+\.\d+)/g,
    expected: () => majorMinor("react-native"),
    required: true,
  },
  {
    label: "React minor",
    source: "package.json pins react at",
    pattern: /React (\d+\.\d+)/g,
    expected: () => majorMinor("react"),
  },
  {
    label: "React Native Web minor",
    source: "package.json pins react-native-web at",
    pattern: /React Native Web (\d+\.\d+)/g,
    expected: () => majorMinor("react-native-web"),
  },
  {
    label: "Expo Router major",
    source: "package.json pins expo-router at",
    pattern: /Expo Router (\d+)/g,
    expected: () => major("expo-router"),
  },
  {
    label: "TypeScript major",
    source: "package.json pins typescript at",
    pattern: /TypeScript (\d+)/g,
    expected: () => major("typescript"),
  },
  {
    label: "Zustand major",
    source: "package.json pins zustand at",
    pattern: /Zustand (\d+)/g,
    expected: () => major("zustand"),
  },
  {
    label: "TanStack React Query major",
    source: "package.json pins @tanstack/react-query at",
    pattern: /TanStack React Query (\d+)/g,
    expected: () => major("@tanstack/react-query"),
  },
  {
    label: "AWS Amplify major",
    source: "package.json pins aws-amplify at",
    pattern: /AWS Amplify (\d+)/g,
    expected: () => major("aws-amplify"),
  },
  {
    label: "Stripe major",
    source: "package.json pins stripe at",
    pattern: /Stripe (\d+)/g,
    expected: () => major("stripe"),
  },
  {
    label: "react-hook-form major",
    source: "package.json pins react-hook-form at",
    pattern: /react-hook-form (\d+)/g,
    expected: () => major("react-hook-form"),
  },
  {
    label: "Zod major",
    source: "package.json pins zod at",
    pattern: /Zod (\d+)/g,
    expected: () => major("zod"),
  },
  {
    label: "Reanimated major",
    source: "package.json pins react-native-reanimated at",
    pattern: /Reanimated (\d+)/g,
    expected: () => major("react-native-reanimated"),
  },
  {
    label: "Jest major",
    source: "package.json pins jest at",
    pattern: /Jest (\d+)/g,
    expected: () => major("jest"),
  },
  {
    label: "RNTL major",
    source: "package.json pins @testing-library/react-native at",
    pattern: /RNTL (\d+)/g,
    expected: () => major("@testing-library/react-native"),
  },
  {
    label: "ESLint major",
    source: "package.json pins eslint at",
    pattern: /ESLint (\d+)/g,
    expected: () => major("eslint"),
  },
  {
    label: "component family count",
    source: "packages/ui/docs/components holds",
    pattern: /(\d+) component families/g,
    expected: () => String(countComponentFamilies()),
  },
  {
    label: "screen template count",
    source: "client/templates holds",
    // llms.txt calls them "reusable screens".
    pattern: /(\d+) (?:screen templates|reusable screens)/g,
    expected: () => String(countMetaFolders("client/templates")),
  },
  {
    label: "block count",
    source: "client/blocks holds",
    pattern: /(\d+) blocks/g,
    expected: () => String(countMetaFolders("client/blocks")),
  },
];

const lineNumberOf = (text, index) => text.slice(0, index).split("\n").length;

const problems = [];

for (const claim of CLAIMS) {
  const expected = claim.expected();

  for (const doc of DOCS) {
    const matches = [...doc.text.matchAll(claim.pattern)];

    if (matches.length === 0) {
      if (claim.required && doc === DOCS[0]) {
        problems.push(`${claim.label}: ${doc.name} never states it (expected "${expected}")`);
      }
      continue;
    }

    for (const match of matches) {
      if (match[1] === expected) continue;
      problems.push(
        `${doc.name}:${lineNumberOf(doc.text, match.index)} says "${match[0]}" but ` +
          `${claim.source} ${expected} (${claim.label})`,
      );
    }
  }
}

for (const key of PACKAGE_KEYS) {
  const { name } = readManifest(root, key);
  for (const doc of DOCS.filter((entry) => PACKAGE_LIST_DOCS.includes(entry.name))) {
    if (!doc.text.includes(name)) {
      problems.push(`${doc.name} never names the workspace package ${name} (packages/${key})`);
    }
  }
}

const guides = readdirSync(join(root, "docs"))
  .filter((name) => name.endsWith(".md"))
  .sort();
for (const guide of guides) {
  for (const doc of DOCS.filter((entry) => DOC_INDEX_DOCS.includes(entry.name))) {
    if (!doc.text.includes(`docs/${guide}`)) {
      problems.push(`${doc.name} never links docs/${guide}`);
    }
  }
}

const UPGRADE_GUIDE = "docs/upgrading.md";
const upgradeGuide = readFileSync(join(root, UPGRADE_GUIDE), "utf8");
for (const key of ["ui", "metro"]) {
  const { name, version } = readManifest(root, key);
  // Both places an app takes the version from: the "Current" line and the range to set.
  for (const claim of [`\`${name}\` **${version}**`, `\`^${version}\``]) {
    if (!upgradeGuide.includes(claim)) {
      problems.push(
        `${UPGRADE_GUIDE} never says ${claim}, but packages/${key} is ${version}: ` +
          "update its steps, and move the last release's changes under Older versions",
      );
    }
  }
}

if (problems.length > 0) {
  console.error("✗ Docs claims are out of date:\n");
  for (const problem of problems) console.error(`  ${problem}`);
  console.error("\nUpdate the doc to match the code (or vice versa).");
  process.exit(1);
}

console.log(
  `✓ README.md, AGENTS.md and llms.txt match the code (${CLAIMS.length} version and count claims, ${PACKAGE_KEYS.length} package names, ${guides.length} docs indexed), and docs/upgrading.md names the current packages.`,
);
