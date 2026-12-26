#!/usr/bin/env bun
/**
 * Collects what the Worker uploads into `.stage/`, from a finished web build:
 *
 *   assets/          `dist/client`, plus the prerendered pages under `/_pages/<layout>/`
 *   server/          `dist/server`, for the pages and API routes that need a server
 *
 * Brotli copies go along (`src/index.ts` says why). Gzip copies and source maps stay behind.
 * Run from the repo root after `bun run build && bun run prerender`.
 */
import fs from "node:fs";
import path from "node:path";

import { FFMPEG_WORKER_URL, loadFfmpegWorker } from "../../server/ffmpegWorker.js";

const root = path.resolve(__dirname, "../..");
const stage = path.join(__dirname, ".stage");
const copy = (from: string, to: string) =>
  fs.cpSync(path.join(root, from), path.join(stage, to), {
    recursive: true,
    filter: (file) => !/\.(gz|map)$/.test(file),
  });

for (const dir of ["dist/client", "dist/pages", "dist/server"]) {
  if (!fs.existsSync(path.join(root, dir))) throw new Error(`No ${dir}: run \`bun run build && bun run prerender\` first.`);
}
fs.rmSync(stage, { recursive: true, force: true });
copy("dist/client", "assets");
copy("dist/pages", "assets/_pages");
copy("dist/server", "server");

const ffmpegWorker = loadFfmpegWorker(root) as { contents: string } | null;
if (ffmpegWorker) fs.writeFileSync(path.join(stage, "assets", FFMPEG_WORKER_URL), ffmpegWorker.contents);

// The same lifetimes as `server/http/staticFiles.ts`. `!` drops a value an earlier rule set.
fs.writeFileSync(
  path.join(stage, "assets/_headers"),
  `/*
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
/_expo/static/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  ! Cache-Control
  Cache-Control: public, max-age=2592000, stale-while-revalidate=604800
${FFMPEG_WORKER_URL}
  ! Cache-Control
  Cache-Control: public, max-age=3600
`,
);
console.log(`Staged in ${path.relative(root, stage)}`);
