#!/usr/bin/env bun
/**
 * Reads every page of the web build the way a crawler does: one request with no
 * cookies, and only the HTML that comes back, before any JavaScript runs.
 *
 * Unit tests cannot see this. A title can be right in the browser and missing
 * from the server's HTML, and a screen that covers the app on a first visit
 * covers every page for a crawler, because each of its requests is a first visit.
 *
 * It fails when `/` or a tab sends a phone no words of its own: on a slow
 * connection that page stays blank until the app's script has run.
 *
 * It also fails when a route declares a data loader the build left out: such a
 * page still answers 200 with a title, but its data never loads.
 *
 * Usage:
 *   bun run build && bun run server-html
 */
import fs from "node:fs";
import path from "node:path";

const CRAWLER = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

/** The server draws the phone layout for this one, as the page's own words are where it matters. */
const PHONE = "Mozilla/5.0 (Linux; Android 11; Pixel 4a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36";

/** An address for each route with a parameter, and one that no page answers. */
const EXAMPLES: Record<string, string> = {
  "/components/[id]": "/components/Button",
  "/blocks/[id]": "/blocks/sign-in-form",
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

/** Whether a route is one a visit usually starts on: `/`, or a tab. */
export function isFirstPage(page: string): boolean {
  return addressOf(page) === "/" || page.includes("/(tabs)/");
}

/**
 * What is wrong when the HTML has none of the page's own words, which start at
 * its `<h1>`. The words around it do not count: a stack page's HTML also holds
 * the screen under it, and a sidebar is there on every page.
 */
export function missingWords(html: string): string | undefined {
  const body = html.slice(html.indexOf("<body")).replace(/<(script|style|template|svg)\b[^>]*>[\s\S]*?<\/\1>/g, " ");
  const at = body.lastIndexOf("<h1");
  if (at === -1) return "sends no <h1>, so a slow phone shows no words of this page until the app's script has run";
  const [title, rest = ""] = body.slice(at).split(/<\/h1>/, 2);
  // Counted one by one: inline tags and scripts without spaces both split words.
  const says = (text: string) => (text.match(/\p{L}/gu)?.length ?? 0) > 1;
  const words = (part: string) => decode(part.replace(/<[^>]*>|&#\w+;/g, " ")).replace(/\s+/g, " ").trim();
  if (says(words(title)) && says(words(rest))) return undefined;
  return `sends no words but its title "${words(title)}", so a slow phone shows a blank page until the app's script has run`;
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

type HtmlRoute = { page: string; loader?: string };

/** Whether a route file declares a data loader the export can detect. */
export function declaresLoader(source: string): boolean {
  return /^export\s+(?:const\s+loader\b|(?:async\s+)?function\s+loader\b)/m.test(source);
}

/** Pages whose route file declares a loader the build has no bundle for. */
export function missingLoaders(routes: HtmlRoute[], sourceOf: (page: string) => string | undefined): string[] {
  return routes.filter((route) => !route.loader && declaresLoader(sourceOf(route.page) ?? "")).map((route) => route.page);
}

async function main() {
  const root = process.cwd();
  const manifest = path.join(root, "dist/server/_expo/routes.json");
  if (!fs.existsSync(manifest)) throw new Error("No web build in dist/: run `bun run build` first.");
  const { htmlRoutes } = JSON.parse(fs.readFileSync(manifest, "utf-8")) as { htmlRoutes: HtmlRoute[] };

  const missing = missingLoaders(htmlRoutes, (page) => {
    const file = path.join(root, "app", `${page}.tsx`);
    return fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : undefined;
  });
  if (missing.length > 0) {
    console.error(`The build has no data loader for ${missing.join(", ")}.`);
    console.error("A Metro cache from another checkout can cause this. Clear it with `bunx expo export -p web --output-dir dist --clear`, then build again.");
    process.exit(1);
  }

  const routes = htmlRoutes.map(({ page }) => addressOf(page)).filter((address) => address !== SITEMAP);
  const addresses = routes.map((address) => {
    if (!address.includes("[")) return address;
    const example = EXAMPLES[address];
    if (!example) throw new Error(`Add an example address for ${address} to EXAMPLES in scripts/check-server-html.ts.`);
    return example;
  });

  const { createRequestHandler } = await import("expo-server/adapter/bun");
  const handler = createRequestHandler({ build: path.join(root, "dist/server") });
  const get = (address: string, userAgent: string) =>
    handler(new Request(`http://localhost${address}`, { headers: { accept: "text/html", "user-agent": userAgent } }));
  const pages: Page[] = [];
  for (const address of [...new Set(addresses), NO_SUCH_PAGE]) {
    const response = await get(address, CRAWLER);
    pages.push({ address, status: response.status, html: await response.text() });
  }

  const wordless: string[] = [];
  const firstPages = new Set(htmlRoutes.filter(({ page }) => isFirstPage(page)).map(({ page }) => addressOf(page)));
  for (const address of firstPages) {
    if (address.includes("[")) continue;
    const problem = missingWords(await (await get(address, PHONE)).text());
    if (problem) wordless.push(`${address} ${problem}.`);
  }
  if (wordless.length > 0) {
    console.error(wordless.join("\n"));
    console.error(
      "\nSomething draws the page in the browser only: a `Hydrated` or `Suspense` around all of it, a spinner while data or" +
        "\nthe session loads, or `useEffect` filling it. Render its heading and first sentence on the server" +
        "\n(docs/server-guide.md, First Words and Early Taps).",
    );
    process.exit(1);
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
  console.log(`Read ${pages.length} pages without cookies or JavaScript: each has its own title and description, and ${firstPages.size} first pages have their words.`);
  process.exit(0);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
