/**
 * The package's dependency rules, enforced on the source:
 * - zod is the only third-party import; no React, React Native, Expo,
 *   TanStack, Drizzle or database driver anywhere under src.
 * - The entries that run in Hermes and browsers (root, client, react-query)
 *   import no Node built-in at all.
 * - server and http may import `node:async_hooks` and no other built-in
 *   (the HTTP handler is mounted under Node/Express and Bun).
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = join(import.meta.dir, "..", "src");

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
const PORTABLE = (path: string) => !path.startsWith("server/") && !path.startsWith("http/") && !path.startsWith("mcp/") && !path.startsWith("testing/");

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

  test("zod is the only third-party import", () => {
    const thirdParty = sources.flatMap(({ path, specs }) =>
      specs.filter((spec) => !spec.startsWith(".") && !NODE_BUILTIN.test(spec) && spec !== "zod").map((spec) => `${path}: ${spec}`),
    );
    expect(thirdParty).toEqual([]);
  });

  test("root, client and react-query import no Node built-in", () => {
    const offenders = sources
      .filter(({ path }) => PORTABLE(path))
      .flatMap(({ path, specs }) => specs.filter((spec) => NODE_BUILTIN.test(spec)).map((spec) => `${path}: ${spec}`));
    expect(offenders).toEqual([]);
  });

  test("server and http use node:async_hooks and nothing else from Node", () => {
    const builtins = sources.flatMap(({ path, specs }) => specs.filter((spec) => NODE_BUILTIN.test(spec)).map((spec) => `${path}: ${spec}`));
    expect(builtins).toEqual(["server/runtime.ts: node:async_hooks"]);
  });

  test("the portable entries reach no server module", () => {
    const offenders = sources
      .filter(({ path }) => PORTABLE(path))
      .flatMap(({ path, specs }) => specs.filter((spec) => /(^|\/)(server|http|mcp|testing)\//.test(spec)).map((spec) => `${path}: ${spec}`));
    expect(offenders).toEqual([]);
  });
});
