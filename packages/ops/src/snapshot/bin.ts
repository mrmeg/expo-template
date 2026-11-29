#!/usr/bin/env bun
/**
 * The `ops-snapshot` bin. Run with Bun, which imports a TypeScript registry
 * module as is: `ops-snapshot write --registry core/index.ts --out
 * core/operations.snapshot.json`, then `ops-snapshot check --registry
 * core/index.ts --snapshot core/operations.snapshot.json`.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { runCli } from "./cli";

async function main(): Promise<void> {
  const cwd = process.cwd();
  const code = await runCli(process.argv.slice(2), {
    resolve: (path) => resolve(cwd, path),
    readFile: (path) => readFile(path, "utf8"),
    writeFile: async (path, text) => {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, text);
    },
    load: async (path) => (await import(pathToFileURL(path).href)) as Record<string, unknown>,
    out: (text) => process.stdout.write(`${text}\n`),
    err: (text) => process.stderr.write(`${text}\n`),
  });
  process.exitCode = code;
}

void main();
