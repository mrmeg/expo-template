/**
 * @jest-environment node
 *
 * The package's dependency rules, enforced on the source:
 * - zod is the only third-party import; no React, React Native, Expo,
 *   TanStack, Drizzle or database driver anywhere under src. The one
 *   exception is `./eslint`, which imports ESLint's types (an optional peer).
 * - The entries that run in Hermes and browsers (root, client, react-query)
 *   import no Node built-in at all, and are listed by name: a new folder is
 *   not portable until it is added here.
 * - `./server` may import `node:async_hooks` and no other built-in; the
 *   `ops-snapshot` bin may use the file system; `./http` and `./eslint` use no
 *   built-in (`./http` is mounted under Node, Bun and Expo Router).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = join(__dirname, "..", "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith(".ts") ? [path] : [];
  });
}

/** Every module specifier: static imports and re-exports (type-only too), dynamic import(), require(). */
export function specifiers(source: string): string[] {
  const found: string[] = [];
  const patterns = [
    /(?:^|[\s;])(?:import|export)\s+(?:type\s+)?(?:[\w*\s{},$]+?\s+from\s+)?["']([^"']+)["']/gm,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) for (const match of source.matchAll(pattern)) found.push(match[1]!);
  return found;
}

const FORBIDDEN = [/^react($|\/)/, /^react-native($|\/)/, /^expo($|-|\/)/, /^@expo\//, /^@tanstack\//, /^drizzle-orm($|\/)/, /^postgres($|\/)/, /^pg($|\/)/];
const NODE_BUILTIN = /^node:|^(fs|path|crypto|async_hooks|buffer|stream|util|events|http|https|net|os|url|child_process)($|\/)/;
/** The modules the root, `./client` and `./react-query` entries are made of. */
const PORTABLE_FILES = new Set(["index.ts", "operation.ts", "errors.ts", "wire.ts", "app-config.ts"]);
const PORTABLE = (path: string) => PORTABLE_FILES.has(path) || path.startsWith("client/") || path.startsWith("react-query/");
/** The only third-party import outside zod: ESLint (its types), inside `./eslint`. */
const ALLOWED_THIRD_PARTY = (path: string, spec: string) => spec === "zod" || (spec === "eslint" && path.startsWith("eslint/"));

describe("import guard", () => {
  const sources = files(SRC).map((path) => ({ path: relative(SRC, path), specs: specifiers(readFileSync(path, "utf8")) }));

  test("the scanner sees every import form", () => {
    expect(
      specifiers(`import a from "react";\nimport type { B } from 'expo-router';\nexport * from "pg";\nexport { c } from "postgres";\nconst d = await import("drizzle-orm");\nconst e = require("react-native");\nimport "@tanstack/react-query";`),
    ).toEqual(["react", "expo-router", "pg", "postgres", "@tanstack/react-query", "drizzle-orm", "react-native"]);
  });

  test("finds the package source", () => {
    expect(sources.length).toBeGreaterThan(10);
  });

  test("no React, React Native, Expo, TanStack, Drizzle or database driver", () => {
    const offenders = sources.flatMap(({ path, specs }) => specs.filter((spec) => FORBIDDEN.some((re) => re.test(spec))).map((spec) => `${path}: ${spec}`));
    expect(offenders).toEqual([]);
  });

  test("zod is the only third-party import (and ESLint's types, in ./eslint only)", () => {
    const thirdParty = sources.flatMap(({ path, specs }) =>
      specs.filter((spec) => !spec.startsWith(".") && !NODE_BUILTIN.test(spec) && !ALLOWED_THIRD_PARTY(path, spec)).map((spec) => `${path}: ${spec}`),
    );
    expect(thirdParty).toEqual([]);
  });

  test("./eslint imports ESLint for types only, so loading it needs no ESLint", () => {
    const eslintSources = sources.filter(({ path }) => path.startsWith("eslint/"));
    expect(eslintSources.length).toBeGreaterThan(0);
    const valueImports = eslintSources.flatMap(({ path }) =>
      [...readFileSync(join(SRC, path), "utf8").matchAll(/^import\s+(?!type\s)[^;]*from\s+["']eslint["']/gm)].map(() => path),
    );
    expect(valueImports).toEqual([]);
  });

  test("the portable entries are the files they were", () => {
    expect(sources.filter(({ path }) => PORTABLE(path)).map(({ path }) => path).sort()).toEqual([
      "app-config.ts",
      "client/index.ts",
      "client/offline.ts",
      "errors.ts",
      "index.ts",
      "operation.ts",
      "react-query/index.ts",
      "wire.ts",
    ]);
  });

  test("root, client and react-query import no Node built-in", () => {
    const offenders = sources
      .filter(({ path }) => PORTABLE(path))
      .flatMap(({ path, specs }) => specs.filter((spec) => NODE_BUILTIN.test(spec)).map((spec) => `${path}: ${spec}`));
    expect(offenders).toEqual([]);
  });

  test("only ./server (node:async_hooks) and the ops-snapshot bin (the file system) import Node built-ins", () => {
    const builtins = sources.flatMap(({ path, specs }) => specs.filter((spec) => NODE_BUILTIN.test(spec)).map((spec) => `${path}: ${spec}`));
    expect(builtins.sort()).toEqual([
      "server/runtime.ts: node:async_hooks",
      "snapshot/bin.ts: node:fs/promises",
      "snapshot/bin.ts: node:path",
      "snapshot/bin.ts: node:url",
    ]);
  });

  test("the portable entries reach no server module", () => {
    const offenders = sources
      .filter(({ path }) => PORTABLE(path))
      .flatMap(({ path, specs }) =>
        specs.filter((spec) => /(^|\/)(server|http|mcp|testing|eslint|snapshot)\//.test(spec)).map((spec) => `${path}: ${spec}`),
      );
    expect(offenders).toEqual([]);
  });
});
