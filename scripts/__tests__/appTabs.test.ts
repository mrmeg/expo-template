/** `bun run init --tabs`: what it accepts, and what it writes into a project. */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  applyAppTabs,
  findAddressClashes,
  findUnknownIcons,
  hasOwnTabs,
  maestroTabsFlow,
  parseTabs,
  tabScreenSource,
  writeNavDestinations,
} from "../lib/appTabs";

const ROOT = path.resolve(__dirname, "../..");
const NAV = "client/features/navigation/navDestinations.ts";
/** The list as the template ships it, also when this runs in an app that has its own tabs. */
const TEMPLATE_NAV = `export const NAV_DESTINATIONS: readonly NavDestination[] = [
  { name: "index", label: "Explore", icon: "compass" },
];
export const APP_PAGES: readonly AppPage[] = [];
export const GALLERY_HOME: "/" | "/library" = "/";
`;

describe("parseTabs", () => {
  it("makes the first tab the index route and the rest slugs of their labels", () => {
    expect(parseTabs("Tools:wrench, Lending desk ,Réglages")).toEqual({
      tabs: [
        { name: "index", label: "Tools", icon: "wrench" },
        { name: "lending-desk", label: "Lending desk" },
        { name: "reglages", label: "Réglages" },
      ],
      errors: [],
    });
  });

  it.each([
    ["Tools", /2 to 4 tabs/],
    ["A,B,C,D,E", /2 to 4 tabs/],
    ["Home,Loans", /says nothing about the app/],
    ["Tools:house,Loans", /every app's first tab/],
    ["Tools:home,Loans", /every app's first tab/],
    ["Tools,tools", /Two tabs/],
    ["Tools,!!", /no letters/],
    ["Tools,A very long tab label", /too long/],
    ["Profile,Tools", /can't be the first tab/],
  ])("refuses %s", (input, message) => {
    expect(parseTabs(input).errors.join("\n")).toMatch(message);
  });
});

describe("checks against the project", () => {
  it("refuses an address another route has, and allows the template's own pages", () => {
    const clashes = findAddressClashes(ROOT, parseTabs("Tools,Tasks,Settings").tabs);
    expect(clashes).toHaveLength(1);
    expect(clashes[0]).toMatch(/\/tasks, which app\/\(main\)\/\(demos\)\/tasks\.tsx has/);
    expect(findAddressClashes(ROOT, parseTabs("Tools,Library").tabs)).toHaveLength(1);
  });

  it("refuses an icon Lucide does not have", () => {
    expect(findUnknownIcons(ROOT, parseTabs("Tools:wrench,Loans").tabs)).toEqual([]);
    expect(findUnknownIcons(ROOT, parseTabs("Tools:wrenchh,Loans").tabs)[0]).toMatch(/not a Lucide icon/);
  });
});

describe("writeNavDestinations", () => {
  it("writes the tabs, puts the template's screens beside them and moves the gallery", () => {
    const source = writeNavDestinations(TEMPLATE_NAV, parseTabs("Tools:wrench,Settings").tabs);
    expect(source).toContain("{ name: \"index\", label: \"Tools\", icon: \"wrench\" },");
    expect(source).toContain("{ name: \"settings\", label: \"Settings\" },\n];");
    expect(source).toContain("{ name: \"profile\", label: \"Profile\" },");
    expect(source).toContain("{ name: \"media\", label: \"Media\", unlisted: true },");
    expect(hasOwnTabs(TEMPLATE_NAV)).toBe(false);
    expect(hasOwnTabs(source)).toBe(true);
  });

  it("matches the file the app has", () => {
    const real = fs.readFileSync(path.join(ROOT, NAV), "utf8");
    if (hasOwnTabs(real)) return;
    expect(hasOwnTabs(writeNavDestinations(real, parseTabs("Tools,Loans").tabs))).toBe(true);
  });
});

describe("tabScreenSource", () => {
  it("links the other pages from the last tab only", () => {
    const { tabs } = parseTabs("Tools,Loans");
    expect(tabScreenSource("ToolsScreen", tabs[0], false)).not.toContain("AppPageLinks");
    expect(tabScreenSource("LoansScreen", tabs[1], true)).toContain("<AppPageLinks />");
  });
});

describe("maestroTabsFlow", () => {
  it("visits every tab after the first", () => {
    const flow = maestroTabsFlow(parseTabs("Tools,Loans,Settings").tabs);
    expect(flow.match(/text: "(Loans|Settings)"/g)).toHaveLength(2);
    expect(flow).toContain("id: \"loans-screen\"");
  });
});

describe("applyAppTabs", () => {
  let root: string;
  const write = (file: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  };
  const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "app-tabs-"));
    for (const name of ["index", "media", "profile", "settings"]) write(`app/(main)/(tabs)/${name}.tsx`, name);
    write(NAV, TEMPLATE_NAV);
    write("scripts/check-feature-isolation.js", "const ALLOWED_DEPENDENCIES = {\n  app: {},\n};\n");
    write("client/icons.json", JSON.stringify({ icons: ["compass", "user"], tabIcons: ["compass"] }));
    write("client/features/tasks/TasksScreen.tsx", "taken");
    write("__tests__/profile.test.tsx", "import P from \"@/app/(main)/(tabs)/profile\";\n\"(main)/(tabs)/profile-photo\"");
    write(".maestro/tabs.yml", "old");
    write(".maestro/templates.yml", "gallery");
    write(".maestro/launch.yml", "id: \"explore-screen\"\n- assertVisible: \"Templates\"\n");
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it("writes a screen and a route per tab and moves the rest without changing addresses", () => {
    const { tabs } = parseTabs("Tools:wrench,Tasks,Settings");
    const result = applyAppTabs(root, tabs);

    expect(read("app/(main)/(tabs)/index.tsx")).toContain("@/client/features/tools/ToolsScreen");
    // A feature folder of that name exists, so the tab gets one of its own.
    expect(read("client/features/tasks/TasksScreen.tsx")).toBe("taken");
    expect(read("app/(main)/(tabs)/tasks.tsx")).toContain("@/client/features/tasks-tab/TasksScreen");
    expect(read("app/(main)/(tabs)/settings.tsx")).toBe("settings");
    expect(read("app/(main)/(pages)/profile.tsx")).toBe("profile");
    expect(read("app/(main)/(pages)/media.tsx")).toBe("media");
    expect(fs.existsSync(path.join(root, "app/(main)/(tabs)/profile.tsx"))).toBe(false);
    expect(read("app/(main)/(demos)/library.tsx")).toContain("ExploreScreen");

    expect(read("scripts/check-feature-isolation.js")).toMatch(/"tools": \{ allowed: \[\].*\n\s+"tasks-tab": /);

    expect(result.moved.sort()).toEqual(["media", "profile"]);
    expect(read("__tests__/profile.test.tsx")).toBe(
      "import P from \"@/app/(main)/(pages)/profile\";\n\"(main)/(tabs)/profile-photo\"",
    );
    expect(result.iconsChanged).toBe(true);
    expect(JSON.parse(read("client/icons.json"))).toEqual({
      icons: ["compass", "user", "wrench"],
      tabIcons: ["wrench"],
    });
  });

  it("points the smoke flows at the app's tabs", () => {
    applyAppTabs(root, parseTabs("Tools,Loans").tabs);
    expect(fs.existsSync(path.join(root, ".maestro/templates.yml"))).toBe(false);
    expect(read(".maestro/launch.yml")).toBe("id: \"first-tab-screen\"\n");
    expect(read(".maestro/tabs.yml")).toContain("text: \"Loans\"");
  });
});
