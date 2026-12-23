#!/usr/bin/env bun
/**
 * Serves the web build the way different hosting would, with the distance to the
 * visitor built in, so the difference can be felt on one machine.
 *
 *   bun run static-preview --mode=server   every request goes to a server ORIGIN_MS away
 *   bun run static-preview --mode=one      files from an edge EDGE_MS away, one layout per page
 *   bun run static-preview --mode=two      the same, and the edge picks phone or desktop
 *
 * In the edge modes, pages with a loader, API routes and addresses with a query still
 * go to the server. `PORT`, `EDGE_MS` (15) and `ORIGIN_MS` (80) come from the
 * environment. Run `bun run build && bun run prerender` first. The wait stands in for one round trip; a first visit to a real host adds
 * two or three more to connect, so real differences on a first page are larger.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequestHandler } from "expo-server/adapter/bun";

import { createHandler, type PeerInfo } from "../server/http/createHandler";
import { resolveSsrViewportWidth, SSR_VIEWPORT } from "../shared/ssrViewport";
import { fileOf } from "./prerender";

declare const Bun: {
  serve(options: { port: number; fetch(request: Request, server: PeerInfo): Promise<Response> }): unknown;
};

const mode = process.argv.find((arg) => arg.startsWith("--mode="))?.slice("--mode=".length) ?? "two";
if (!["server", "one", "two"].includes(mode)) throw new Error("--mode is server, one or two.");
const port = Number(process.env.PORT || 3000);
const edgeMs = Number(process.env.EDGE_MS ?? 15);
const originMs = Number(process.env.ORIGIN_MS ?? 80);

const root = process.cwd();
const clientDir = path.join(root, "dist/client");
const pagesDir = path.join(root, "dist/pages");
const origin = createHandler({
  clientDir,
  expoHandler: createRequestHandler({ build: path.join(root, "dist/server") }),
  log: null,
});
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function pageFile(request: Request, url: URL): string | null {
  if (mode === "server" || url.search || (request.method !== "GET" && request.method !== "HEAD")) return null;
  const width = resolveSsrViewportWidth(request.headers.get("cookie"), request.headers.get("user-agent"));
  const layout = mode === "two" && width < SSR_VIEWPORT.TABLET ? "phone" : "desktop";
  const file = path.resolve(pagesDir, layout, fileOf(decodeURIComponent(url.pathname)));
  return file.startsWith(pagesDir + path.sep) && fs.existsSync(file) ? file : null;
}

Bun.serve({
  port,
  async fetch(request, server) {
    const url = new URL(request.url);
    const file = pageFile(request, url);
    if (file) {
      await wait(edgeMs);
      const { mtimeMs, size } = fs.statSync(file);
      const etag = `"${mtimeMs.toString(36)}-${size.toString(36)}"`;
      // Always asked for again, answered with 304 until the next deploy: a page kept
      // any longer would name chunks a deploy has removed.
      const headers = new Headers({
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Content-Type": "text/html; charset=utf-8",
        ETag: etag,
        Vary: "Accept-Encoding",
        "X-Served-By": "edge",
      });
      if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
      const brotli = request.headers.get("accept-encoding")?.includes("br");
      if (brotli) headers.set("Content-Encoding", "br");
      return new Response(fs.readFileSync(brotli ? `${file}.br` : file), { headers });
    }
    const isFile = /^\/(_expo\/static|assets|fonts)\/|\.[a-z0-9]+$/i.test(url.pathname);
    await wait(mode !== "server" && isFile ? edgeMs : originMs);
    return origin(request, server);
  },
});
console.log(`${mode}: http://localhost:${port} (edge ${edgeMs} ms, server ${originMs} ms)`);
