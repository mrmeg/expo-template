#!/usr/bin/env bun
/**
 * `bun run email:preview`: every default email from `@mrmeg/email`, rendered
 * with the starter's brand (`server/email/brand.ts`) into `.email-preview/`.
 * Open `.email-preview/index.html`.
 *
 * An app on the published package runs `bunx mrmeg-email preview …` itself. In
 * this repo the bin would load `@mrmeg/email` from `dist`, which is never built
 * here, so this runs the package's source CLI under the `@mrmeg/source` condition.
 */
import path from "node:path";

import { runWithSourceCondition } from "./lib/sourceCondition";

const ROOT = path.resolve(__dirname, "..");
const CLI = path.join(ROOT, "packages/email/src/cli.ts");

process.chdir(ROOT);
process.exit(runWithSourceCondition([CLI, "preview", "--brand", "server/email/brand.ts", "--out", ".email-preview"]));
