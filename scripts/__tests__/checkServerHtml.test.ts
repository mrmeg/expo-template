import { addressOf, declaresLoader, isFirstPage, missingLoaders, missingWords, problemsWith, repeatedTitles, titleOf } from "../check-server-html";

const page = (head: string, body = "") => `<html><head>${head}</head><body>${body}</body></html>`;

const GOOD = page(
  '<title data-rh="true">Looks</title><meta data-rh="true" name="description" content="Style references"/><meta property="og:title" content="Looks"/>',
);

describe("addressOf", () => {
  it("drops route groups and index", () => {
    expect(addressOf("/(main)/(tabs)/index")).toBe("/");
    expect(addressOf("/(main)/(demos)/looks/index")).toBe("/looks");
    expect(addressOf("/(main)/(demos)/looks/[id]")).toBe("/looks/[id]");
    expect(addressOf("/billing/return")).toBe("/billing/return");
  });
});

describe("titleOf", () => {
  it("reads the document's title, decoded, and not one inside an inline SVG", () => {
    expect(titleOf(page("<title>Plans &amp; pricing</title>", "<svg><title>Logo</title></svg>"))).toEqual([
      "Plans & pricing",
    ]);
  });
});

describe("problemsWith", () => {
  const check = (html: string, status = 200, address = "/looks") => problemsWith({ address, status, html });

  it("passes a page with one title, one description and a matching preview title", () => {
    expect(check(GOOD)).toEqual([]);
  });

  it("reports a page that answers with an error", () => {
    expect(check(GOOD, 500)).toEqual(["answered 500, not 200"]);
  });

  it("reports missing and doubled tags", () => {
    expect(check(page(""))).toHaveLength(3);
    const doubled = GOOD.replace("</head>", '<title>Expo Template</title><meta name="description" content="Default"/></head>');
    expect(check(doubled)).toEqual([
      'has 2 titles, not one: ["Looks","Expo Template"]',
      "has 2 descriptions, not one",
    ]);
  });

  it("reports onboarding shown in place of the page", () => {
    const covered = GOOD.replace("<body>", '<body><div data-testid="onboarding-gate">Skip</div>');
    expect(check(covered)).toEqual(["shows onboarding in place of the page"]);
  });

  it("wants a 404, and no description, for an address no page answers", () => {
    const html = page('<title>Page not found</title><meta property="og:title" content="Page not found"/>');
    expect(check(html, 404, "/no-such-page")).toEqual([]);
    expect(check(html, 200, "/no-such-page")).toEqual(["answered 200, not 404"]);
  });
});

describe("isFirstPage", () => {
  it("is the home page and every tab", () => {
    expect(isFirstPage("/(main)/(tabs)/index")).toBe(true);
    expect(isFirstPage("/(main)/(tabs)/stock")).toBe(true);
    expect(isFirstPage("/index")).toBe(true);
    expect(isFirstPage("/(main)/(demos)/looks/index")).toBe(false);
  });
});

describe("missingWords", () => {
  const underneath = "<div>Orders</div><div>Nothing here yet.</div>";

  it("passes a page with its title and a sentence", () => {
    expect(missingWords(page("", '<h1 class="t">Stock</h1><div><span>Nothing here yet.</span></div>'))).toBeUndefined();
    expect(missingWords(page("", "<h1>Аренда</h1><p>Свободные дорожки</p>"))).toBeUndefined();
    expect(missingWords(page("", "<h1>首页</h1><p><span>我</span><span>们</span></p>"))).toBeUndefined();
  });

  it("names a page with only its title, whatever the screen under it says", () => {
    const spinner = `${underneath}<h1>Profile</h1><div role="progressbar"><svg><title>Loading</title></svg></div><script>var words = "Not words"</script>`;
    expect(missingWords(page("", "<h1>Stock</h1><p>&#x1F4A1;</p>"))).toMatch(/^sends no words but its title/);
    expect(missingWords(page("", spinner))).toBe(
      'sends no words but its title "Profile", so a slow phone shows a blank page until the app\'s script has run',
    );
  });

  it("names a page without a heading", () => {
    expect(missingWords(page("", underneath))).toMatch(/^sends no <h1>/);
  });
});

describe("repeatedTitles", () => {
  it("names the addresses that share a title", () => {
    const pages = ["/looks", "/blocks"].map((address) => ({ address, status: 200, html: GOOD }));
    expect(repeatedTitles(pages)).toEqual(['"Looks" is the title of /looks, /blocks']);
    expect(repeatedTitles(pages.slice(0, 1))).toEqual([]);
  });
});

describe("missingLoaders", () => {
  const files: Record<string, string> = {
    "/tasks": 'import { tasksLoader } from "./loader";\nexport const loader = tasksLoader;\n',
    "/news": "export async function loader() {}\n",
    "/about": "export { default } from './About';\n",
  };
  const sourceOf = (page: string) => files[page];

  it("names a page whose route declares a loader the build left out", () => {
    expect(missingLoaders([{ page: "/tasks" }, { page: "/news" }, { page: "/about" }, { page: "/_sitemap" }], sourceOf)).toEqual([
      "/tasks",
      "/news",
    ]);
  });

  it("passes when the build has the loader", () => {
    expect(missingLoaders([{ page: "/tasks", loader: "_expo/loaders/tasks.js" }, { page: "/about" }], sourceOf)).toEqual([]);
  });

  it("does not take another export for a loader", () => {
    expect(declaresLoader("export const loaderState = 1;\nconst loader = 2;")).toBe(false);
  });
});
