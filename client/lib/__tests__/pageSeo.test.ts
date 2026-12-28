/**
 * Every page has its own title and description, in the server's HTML too.
 *
 * Reads the page files as text: `generateMetadata` runs on the server only, and
 * Expo's Babel plugin takes it out of the browser bundle only where the page
 * declares it, so the shape of that line matters as much as what it returns.
 */

import fs from "fs";
import path from "path";

import { routeMetadata, seoForPath, SITE_NAME } from "../pageSeo";

const APP = path.resolve(__dirname, "../../../app");

const EXAMPLES: Record<string, string> = {
  "/components/[id]": "/components/Button",
  "/blocks/[id]": "/blocks/sign-in-form",
  "/templates/[id]": "/templates/pricing",
  "/looks/[id]": "/looks/glass",
  "/server-alpha/[example]": "/server-alpha/anything",
};

const pageFiles = (fs.readdirSync(APP, { recursive: true }) as string[])
  .filter((file) => file.endsWith(".tsx") && !/(^|\/)(_layout|\+html)\b/.test(file))
  .sort();

/** `(main)/(demos)/looks/index.tsx` → `/looks` */
function addressOf(file: string): string {
  const address = `/${file}`
    .replace(/\.tsx$/, "")
    .replace(/\/\([^/]+\)/g, "")
    .replace(/\/index$/, "");
  return EXAMPLES[address] ?? (address || "/");
}

const request = (address: string) =>
  ({ url: `https://app.test${address}`, method: "GET" }) as Parameters<typeof routeMetadata>[0];

describe("page files", () => {
  it.each(pageFiles)("%s declares generateMetadata", (file) => {
    expect(fs.readFileSync(path.join(APP, file), "utf8")).toMatch(
      /^export const generateMetadata = routeMetadata;$/m,
    );
  });

  const addresses = pageFiles.filter((file) => file !== "+not-found.tsx").map(addressOf);

  it.each(addresses)("%s has a title and a description", (address) => {
    const { title, description } = seoForPath(address);
    expect(title).not.toMatch(/not found/);
    expect(description).toBeTruthy();
  });

  it("gives no two pages the same title", () => {
    const titles = addresses.map((address) => seoForPath(address).title);
    expect(titles.filter((title, index) => titles.indexOf(title) !== index)).toEqual([]);
  });
});

describe("an app with its own tabs", () => {
  const NAV = "@/client/features/navigation/navDestinations";

  afterEach(() => {
    jest.dontMock(NAV);
    jest.resetModules();
  });

  it("starts each tab and page with a description made from the app's name", () => {
    jest.resetModules();
    jest.doMock(NAV, () => ({
      ...jest.requireActual(NAV),
      // Addresses `init` cannot make (it writes hyphens), so a description written for a real one changes nothing here.
      NAV_DESTINATIONS: [
        { name: "index", label: "Orders" },
        { name: "test_stock", label: "Stock" },
        { name: "explore", label: "Explore" },
      ],
      APP_PAGES: [{ name: "test_help", label: "Help" }],
      GALLERY_HOME: "/library",
      IS_GALLERY_APP: false,
    }));
    const app = require("../pageSeo") as typeof import("../pageSeo");
    expect(app.seoForPath("/").title).toBe(app.SITE_NAME);
    expect(app.seoForPath("/").description).toBeTruthy();
    expect(app.seoForPath("/test_stock").description).toBe(`Stock in ${app.SITE_NAME}.`);
    expect(app.seoForPath("/test_help").description).toBe(`Help in ${app.SITE_NAME}.`);
    // A tab may be called Explore, as the gallery was while it was the first page.
    expect(app.seoForPath("/library").title).not.toBe(app.seoForPath("/explore").title);
  });
});

describe("seoForPath", () => {
  it("reads an address with or without route groups and a trailing slash", () => {
    const looks = seoForPath("/looks");
    expect(looks.title).toBe(`Looks - ${SITE_NAME}`);
    expect(seoForPath("/(main)/(demos)/looks")).toBe(looks);
    expect(seoForPath("/looks/")).toBe(looks);
    expect(seoForPath("/(main)/(tabs)").title).toBe(SITE_NAME);
  });

  it("names the section when an id is unknown", () => {
    expect(seoForPath("/components/Nope")).toMatchObject({
      title: `Component not found - ${SITE_NAME}`,
      noindex: true,
    });
    expect(seoForPath("/blocks/nope").title).toBe(`Block not found - ${SITE_NAME}`);
    expect(seoForPath("/templates/nope").title).toBe(`Screen template not found - ${SITE_NAME}`);
    expect(seoForPath("/looks/nope").title).toBe(`Look not found - ${SITE_NAME}`);
  });

  it("says so for an address no page answers", () => {
    expect(seoForPath("/nope")).toMatchObject({ title: `Page not found - ${SITE_NAME}`, noindex: true });
  });
});

describe("routeMetadata", () => {
  it("returns the page's title and description, and the same for link previews", async () => {
    const { title, description } = seoForPath("/components/Button");
    expect(await routeMetadata(request("/components/Button?tab=props"), {})).toEqual({
      title,
      description,
      openGraph: { title, description, type: "website" },
      twitter: { card: "summary", title, description },
    });
  });

  it("keeps a missing page out of search results", async () => {
    expect(await routeMetadata(request("/looks/nope"), {})).toMatchObject({ robots: "noindex" });
  });

  it("leaves the document's default tags when there is no request", async () => {
    expect(await routeMetadata(undefined, {})).toBeNull();
  });
});
