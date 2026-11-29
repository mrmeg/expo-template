#!/usr/bin/env bun
/**
 * The released-definitions check for this app (`ops-snapshot`, from
 * `@mrmeg/ops`), over the registry `core/index.ts`:
 *
 *   bun run ops:snapshot          write core/operations.snapshot.json (on release; commit it)
 *   bun run ops:snapshot:check    fail when a released definition changed other than by addition
 *
 * An app on the published package runs `bunx ops-snapshot …` itself. In this
 * repo the bin would load `@mrmeg/ops` from `dist`, which is never built here,
 * so this runs the package's source bin under the `@mrmeg/source` condition.
 */
import path from "node:path";

import { runWithSourceCondition } from "./lib/sourceCondition";

const ROOT = path.resolve(__dirname, "..");
const BIN = path.join(ROOT, "packages/ops/src/snapshot/bin.ts");
export const REGISTRY = "core/index.ts";
export const SNAPSHOT = "core/operations.snapshot.json";

const command = process.argv[2];
if (command !== "write" && command !== "check") {
  console.error("usage: bun scripts/ops-snapshot.ts write|check   (bun run ops:snapshot, bun run ops:snapshot:check)");
  process.exit(2);
}

process.chdir(ROOT);
const fileFlag = command === "write" ? "--out" : "--snapshot";
process.exit(runWithSourceCondition([BIN, command, "--registry", REGISTRY, fileFlag, SNAPSHOT]));
