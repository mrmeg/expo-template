#!/usr/bin/env bun
/**
 * `bun run email:preview`: every default email from `@mrmeg/email`, rendered
 * with the starter's brand (`server/email/brand.ts`) into `.email-preview/`.
 * Open `.email-preview/index.html`.
 *
 * An app on the published package runs `bun run mrmeg-email preview …` itself. In
 * this repo the bin would load `@mrmeg/email` from `dist`, which is never built
 * here, so this runs the package's source CLI under the `@mrmeg/source` condition.
 *
 * `.env` holds localhost in development, which the brand refuses, since no reader
 * can open it. Nothing here is sent, so the previews use the placeholder origin.
 */
import path from "node:path";

import { FALLBACK_APP_URL, isLocalHost } from "./apply-cognito-email-templates";
import { runWithSourceCondition } from "./lib/sourceCondition";

const ROOT = path.resolve(__dirname, "..");
const CLI = path.join(ROOT, "packages/email/src/cli.ts");

process.chdir(ROOT);
const appUrl = process.env.EXPO_PUBLIC_APP_URL ?? "";
const local = isLocalHost(appUrl);
if (local) console.log(`EXPO_PUBLIC_APP_URL is ${appUrl}, so the previews link to ${FALLBACK_APP_URL} and show the name in place of the logo.`);
process.exit(
  runWithSourceCondition(
    [CLI, "preview", "--brand", "server/email/brand.ts", "--out", ".email-preview"],
    local ? { EXPO_PUBLIC_APP_URL: FALLBACK_APP_URL } : {},
  ),
);
