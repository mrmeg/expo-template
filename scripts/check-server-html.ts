#!/usr/bin/env bun
/**
 * Reads every page of the web build the way a crawler does: one request with no
 * cookies, and only the HTML that comes back, before any JavaScript runs.
 *
 * Unit tests cannot see this. A title can be right in the browser and missing
 * from the server's HTML, and a screen that covers the app on a first visit
 * covers every page for a crawler, because each of its requests is a first visit.
 *
 * Usage:
 *   bun run build && bun run server-html
 */
import fs from "node:fs";
import path from "node:path";

const CRAWLER = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

/** An address for each route with a parameter, and one that no page answers. */
const EXAMPLES: Record<string, string> = {
  "/components/[id]": "/components/Button",
  "/blocks/[id]": "/blocks/hero",
  "/templates/[id]": "/templates/pricing",
  "/looks/[id]": "/looks/glass",
  "/server-alpha/[example]": "/server-alpha/api-route",
};
const NO_SUCH_PAGE = "/no-such-page";
/** Expo Router's own list of routes, not a page of the app. Nothing links to it. */
const SITEMAP = "/_sitemap";

/** `/(main)/(demos)/looks/index` → `/looks` */
export function addressOf(page: string): string {
  return page.replace(/\/\([^/]+\)/g, "").replace(/\/index$/, "") || "/";
}

const decode = (text: string) =>
  text.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

export type Page = { address: string; status: number; html: string };

function contents(html: string, attribute: "name" | "property", value: string): string[] {
  return [...html.matchAll(/<meta\b[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => tag.includes(`${attribute}="${value}"`))
    .map((tag) => decode(tag.match(/\bcontent="([^"]*)"/)?.[1] ?? ""));
}

export function titleOf(html: string): string[] {
  // Only the document's own title: an inline SVG may carry a <title> too.
  const head = html.slice(0, html.indexOf("</head>"));
  return [...head.matchAll(/<title\b[^>]*>([^<]*)<\/title>/g)].map((match) => decode(match[1]));
}

/** What is wrong with one page's HTML; empty when it is fine. */
export function problemsWith({ address, status, html }: Page): string[] {
  const problems: string[] = [];
  const expected = address === NO_SUCH_PAGE ? 404 : 200;
  if (status !== expected) problems.push(`answered ${status}, not ${expected}`);

  const titles = titleOf(html);
  if (titles.length !== 1 || !titles[0]) problems.push(`has ${titles.length} titles, not one: ${JSON.stringify(titles)}`);
  const descriptions = contents(html, "name", "description");
  // The not-found page has nothing to describe.
  if (address !== NO_SUCH_PAGE && (descriptions.length !== 1 || !descriptions[0])) {
    problems.push(`has ${descriptions.length} descriptions, not one`);
  }
  const shared = contents(html, "property", "og:title");
  if (shared.length !== 1 || shared[0] !== titles[0]) {
    problems.push(`og:title is ${JSON.stringify(shared)}, not the page's title`);
  }
  if (html.includes('data-testid="onboarding-gate"')) problems.push("shows onboarding in place of the page");
  return problems;
}

/** Titles that more than one address carries. */
export function repeatedTitles(pages: Page[]): string[] {
  const byTitle = new Map<string, string[]>();
  for (const page of pages) {
    const title = titleOf(page.html)[0];
    if (title) byTitle.set(title, [...(byTitle.get(title) ?? []), page.address]);
  }
  return [...byTitle]
    .filter(([, addresses]) => addresses.length > 1)
    .map(([title, addresses]) => `"${title}" is the title of ${addresses.join(", ")}`);
}

async function main() {
  const root = process.cwd();
  const manifest = path.join(root, "dist/server/_expo/routes.json");
  if (!fs.existsSync(manifest)) throw new Error("No web build in dist/: run `bun run build` first.");
  const { htmlRoutes } = JSON.parse(fs.readFileSync(manifest, "utf-8")) as { htmlRoutes: { page: string }[] };

  const routes = htmlRoutes.map(({ page }) => addressOf(page)).filter((address) => address !== SITEMAP);
  const addresses = routes.map((address) => {
    if (!address.includes("[")) return address;
    const example = EXAMPLES[address];
    if (!example) throw new Error(`Add an example address for ${address} to EXAMPLES in scripts/check-server-html.ts.`);
    return example;
  });

  const { createRequestHandler } = await import("expo-server/adapter/bun");
  const handler = createRequestHandler({ build: path.join(root, "dist/server") });
  const pages: Page[] = [];
  for (const address of [...new Set(addresses), NO_SUCH_PAGE]) {
    const response = await handler(
      new Request(`http://localhost${address}`, { headers: { accept: "text/html", "user-agent": CRAWLER } }),
    );
    pages.push({ address, status: response.status, html: await response.text() });
  }

  const problems = [
    ...pages.flatMap((page) => problemsWith(page).map((problem) => `${page.address} ${problem}`)),
    ...repeatedTitles(pages),
  ];
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    console.error("\nEach page's title and description are in client/lib/pageSeo.ts (docs/server-guide.md).");
    process.exit(1);
  }
  console.log(`Read ${pages.length} pages without cookies or JavaScript: each has its own title and description.`);
  process.exit(0);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
