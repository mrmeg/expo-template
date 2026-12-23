#!/usr/bin/env bun
/**
 * Writes pages of the web build to HTML files a CDN can serve without a server.
 *
 * Each file is what `dist/server` answers for that address, so it has the page's own
 * markup, title and description. Pages with a `loader` are left out: their HTML
 * depends on the request, and the server keeps rendering them.
 *
 * A page is laid out for a width before any browser is involved, so there are two
 * files for each: `dist/pages/desktop/…` and `dist/pages/phone/…`. A host that can
 * run code per request picks one from the User-Agent. A plain file host has one.
 *
 * Usage:
 *   bun run build && bun run prerender
 */
import fs from "node:fs";
import path from "node:path";
import { brotliCompressSync } from "node:zlib";

import { BLOCKS, COMPONENTS } from "@/client/showcase/registry";
import { addressOf, titleOf } from "./check-server-html";

export const LAYOUTS = {
  desktop: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
  phone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile",
} as const;

/** The addresses of each route with a parameter. */
const PARAMS: Record<string, string[]> = {
  "/components/[id]": COMPONENTS.map(({ id }) => `/components/${id}`),
  "/blocks/[id]": BLOCKS.map(({ id }) => `/blocks/${id}`),
  "/looks/[id]": ["refined", "classic", "meridian", "glass", "editorial"].map((id) => `/looks/${id}`),
  // Each fetches its own data from an API route; nothing to gain from a file.
  "/server-alpha/[example]": [],
};
/** The router's own route list, and a page that only means something with a query. */
const SKIP = new Set(["/_sitemap", "/billing/return", "/+not-found"]);

type Route = { page: string; loader?: string };

export function addressesToPrerender(routes: Route[]): string[] {
  const addresses = routes
    .filter((route) => !route.loader)
    .map((route) => addressOf(route.page))
    .filter((address) => !SKIP.has(address) && !address.startsWith("/+"))
    .flatMap((address) => {
      if (!address.includes("[")) return [address];
      const known = PARAMS[address];
      if (!known) throw new Error(`Add the addresses of ${address} to PARAMS in scripts/prerender.ts.`);
      return known;
    });
  return [...new Set(addresses)];
}

/** `/components/Button` → `components/Button.html`, `/` → `index.html` */
export const fileOf = (address: string) => `${address === "/" ? "index" : address.slice(1)}.html`;

async function main() {
  const root = process.cwd();
  const manifest = path.join(root, "dist/server/_expo/routes.json");
  if (!fs.existsSync(manifest)) throw new Error("No web build in dist/: run `bun run build` first.");
  const { htmlRoutes } = JSON.parse(fs.readFileSync(manifest, "utf-8")) as { htmlRoutes: Route[] };
  const addresses = addressesToPrerender(htmlRoutes);

  const { createRequestHandler } = await import("expo-server/adapter/bun");
  const handler = createRequestHandler({ build: path.join(root, "dist/server") });
  const outDir = path.join(root, "dist/pages");
  fs.rmSync(outDir, { recursive: true, force: true });

  const sizes: number[] = [];
  for (const [layout, userAgent] of Object.entries(LAYOUTS)) {
    for (const address of addresses) {
      const response = await handler(new Request(`http://localhost${address}`, { headers: { accept: "text/html", "user-agent": userAgent } }));
      const html = await response.text();
      const [title] = titleOf(html);
      if (response.status !== 200 || !title || title.includes("not found")) {
        throw new Error(`${address} answered ${response.status} with the title ${JSON.stringify(title)}.`);
      }
      const file = path.join(outDir, layout, fileOf(address));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, html);
      const compressed = brotliCompressSync(html);
      fs.writeFileSync(`${file}.br`, compressed);
      sizes.push(compressed.byteLength);
    }
  }
  sizes.sort((a, b) => a - b);
  const kB = (bytes: number) => `${(bytes / 1024).toFixed(1)} kB`;
  console.log(
    `prerender: ${addresses.length} pages in ${Object.keys(LAYOUTS).length} layouts under dist/pages, ` +
      `${kB(sizes[0])} to ${kB(sizes[sizes.length - 1])} each (brotli)`,
  );
  process.exit(0);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
