/**
 * An app's own tabs: `bun run init --tabs "Tools:wrench,Loans"`.
 *
 * The template opens on its component gallery. This gives a new app two to four
 * tabs named for what it holds, moves the template's own screens out of the tab
 * bar without changing their addresses, and writes a bare screen per tab.
 */
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

export const MIN_TABS = 2;
export const MAX_TABS = 4;
/** A longer label is cut off or shrunk in a native tab bar of four. */
const MAX_LABEL_LENGTH = 14;

/** The template screens that work as a tab or as a page the stack pushes. */
const TEMPLATE_PAGES = [
  { name: "profile", label: "Profile" },
  { name: "settings", label: "Settings" },
  // Off until storage is configured, so nothing links to it.
  { name: "media", label: "Media", unlisted: true },
] as const;

export interface AppTab {
  /** `index` for the first tab, a slug of the label for the rest. */
  name: string;
  label: string;
  icon?: string;
}

export interface TabSelection {
  tabs: AppTab[];
  errors: string[];
}

function slugOf(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function pascalOf(slug: string): string {
  const name = slug.replace(/(^|-)([a-z0-9])/g, (_, __, char: string) => char.toUpperCase());
  return /^[0-9]/.test(name) ? `Tab${name}` : name;
}

/** Parse `Tools:wrench,Loans`: labels in order, each with an icon after a colon if it has one. */
export function parseTabs(input: string): TabSelection {
  const errors: string[] = [];
  const entries = input
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (entries.length < MIN_TABS || entries.length > MAX_TABS) {
    errors.push(`Name ${MIN_TABS} to ${MAX_TABS} tabs, separated by commas (got ${entries.length}).`);
  }

  const tabs = entries.map((entry, index): AppTab => {
    const [label, icon] = entry.split(":").map((part) => part.trim());
    const slug = slugOf(label);
    if (slug === "") errors.push(`"${entry}" has no letters or digits to make an address from.`);
    if (slug === "home" || slug === "index") {
      errors.push(`"${label}" says nothing about the app. Name the first tab for what it shows: Tools, Today, Orders.`);
    }
    if (label.length > MAX_LABEL_LENGTH) {
      errors.push(`"${label}" is too long for a tab: ${MAX_LABEL_LENGTH} characters at most.`);
    }
    if (icon && /^(house|home)(-|$)/.test(icon)) {
      errors.push(`"${label}": a house is every app's first tab. Pick an icon of what the tab holds, or leave it as a word.`);
    }
    if (index === 0 && TEMPLATE_PAGES.some((page) => page.name === slug)) {
      errors.push(`"${label}" can't be the first tab: the app opens there. Put what it is about first.`);
    }
    return { name: index === 0 ? "index" : slug, label, ...(icon ? { icon } : {}) };
  });

  const slugs = tabs.map((tab) => slugOf(tab.label));
  for (const slug of new Set(slugs.filter((slug, index) => slugs.indexOf(slug) !== index))) {
    errors.push(`Two tabs are named "${slug}".`);
  }
  return { tabs, errors };
}

/** Tabs whose address another route file already has, as error messages. */
export function findAddressClashes(projectRoot: string, tabs: AppTab[]): string[] {
  const own = new Set<string>(TEMPLATE_PAGES.map((page) => page.name));
  const taken = new Map<string, string>([["library", "the component gallery"]]);
  const appRoot = path.join(projectRoot, "app");
  const walk = (folder: string) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const absolute = path.join(folder, entry.name);
      const isGroup = /^\(.*\)$/.test(entry.name);
      if (entry.isDirectory() && isGroup) walk(absolute);
      else if (!/^[+_]|^index\./.test(entry.name)) {
        taken.set(entry.name.replace(/\..*$/, ""), path.relative(projectRoot, absolute).split(path.sep).join("/"));
      }
    }
  };
  walk(appRoot);
  return tabs
    .filter((tab) => tab.name !== "index" && !own.has(tab.name) && taken.has(tab.name))
    .map((tab) => `"${tab.label}" needs the address /${tab.name}, which ${taken.get(tab.name)} has. Move that, or use another word.`);
}

/** Icon names that are not in the kit's Lucide snapshot, as error messages. */
export function findUnknownIcons(projectRoot: string, tabs: AppTab[]): string[] {
  const snapshot = JSON.parse(
    fs.readFileSync(path.join(projectRoot, "packages", "ui", "src", "icons", "lucide.json"), "utf8"),
  ) as { icons: Record<string, unknown>; aliases: Record<string, string> };
  return tabs.flatMap(({ icon }) => {
    if (!icon || Object.hasOwn(snapshot.icons, icon)) return [];
    const renamed = Object.hasOwn(snapshot.aliases, icon) ? snapshot.aliases[icon] : null;
    return [
      renamed
        ? `Lucide renamed "${icon}" to "${renamed}". Use that.`
        : `"${icon}" is not a Lucide icon. Search https://lucide.dev/icons.`,
    ];
  });
}

/** `navDestinations.ts` with the app's tabs, its other pages and the gallery's new address. */
export function writeNavDestinations(source: string, tabs: AppTab[]): string {
  const tabRows = tabs.map(
    ({ name, label, icon }) =>
      `  { name: ${JSON.stringify(name)}, label: ${JSON.stringify(label)}${icon ? `, icon: ${JSON.stringify(icon)}` : ""} },`,
  );
  const pageRows = pagesBeside(tabs).map(
    (page) =>
      `  { name: "${page.name}", label: "${page.label}"${"unlisted" in page ? ", unlisted: true" : ""} },`,
  );
  const replaceOnce = (text: string, pattern: RegExp, replacement: string) => {
    if (!pattern.test(text)) throw new Error(`navDestinations.ts has changed: ${pattern} matches nothing.`);
    return text.replace(pattern, () => replacement);
  };
  let next = replaceOnce(
    source,
    /export const NAV_DESTINATIONS: readonly NavDestination\[\] = \[[\s\S]*?\n\];/,
    ["export const NAV_DESTINATIONS: readonly NavDestination[] = [", ...tabRows, "];"].join("\n"),
  );
  next = replaceOnce(
    next,
    /export const APP_PAGES: readonly AppPage\[\] = \[\];/,
    pageRows.length === 0
      ? "export const APP_PAGES: readonly AppPage[] = [];"
      : ["export const APP_PAGES: readonly AppPage[] = [", ...pageRows, "];"].join("\n"),
  );
  return replaceOnce(
    next,
    /export const GALLERY_HOME: "\/" \| "\/library" = "\/";/,
    "export const GALLERY_HOME: \"/\" | \"/library\" = \"/library\";",
  );
}

/** Whether `init` already gave this project its own tabs. */
export function hasOwnTabs(navDestinationsSource: string): boolean {
  return navDestinationsSource.includes("GALLERY_HOME: \"/\" | \"/library\" = \"/library\"");
}

/** The template screens that are not tabs in this app. */
function pagesBeside(tabs: AppTab[]) {
  return TEMPLATE_PAGES.filter((page) => !tabs.some((tab) => tab.name === page.name));
}

const isTemplatePage = (tab: AppTab) => TEMPLATE_PAGES.some((page) => page.name === tab.name);

/** The screen a tab starts with: its title, one line, and room for the real thing. */
export function tabScreenSource(component: string, tab: AppTab, isLast: boolean): string {
  const first = tab.name === "index";
  return `import { StyleSheet, View } from "react-native";
import { spacing } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
${isLast ? "import { AppPageLinks } from \"@/client/features/navigation/AppPageLinks\";\n" : ""}import { PageHeading } from "@/client/features/navigation/PageHeading";
import { tabTitleFor, useTabHeaderTitle, useTabScrollProps } from "@/client/features/navigation/tabTitle";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";

/**
 * The ${tab.label} tab.${first ? " The app opens here, so lead with something real: today's\n * date, a count, the newest thing in it." : ""}
 */
export function ${component}() {
  useTabHeaderTitle("${tab.name}");
  const tabScrollProps = useTabScrollProps("${tab.name}");

  return (
    <Screen
      edges={[]}
      padded={false}
      scroll
      scrollComponent={NativeHeaderScrollView}
      testID="${first ? "first-tab" : tab.name}-screen"
      contentContainerStyle={styles.column}
      scrollProps={{ showsVerticalScrollIndicator: false, ...tabScrollProps }}
    >
      <View style={styles.gutter}>
        <PageHeading screen="(tabs)" title={tabTitleFor("${tab.name}")} />
        <SansSerifText>Nothing here yet.</SansSerifText>
      </View>
${isLast ? "      <AppPageLinks />\n" : ""}    </Screen>
  );
}

const styles = StyleSheet.create({
  // Wide screens cap and centre the column.
  column: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.sectionSpacing,
  },
  gutter: {
    paddingHorizontal: spacing.screenPadding,
    gap: spacing.md,
  },
});
`;
}

function routeSource(component: string, from: string): string {
  return `import { ${component} } from "${from}";
import { routeMetadata } from "@/client/lib/pageSeo";

export const generateMetadata = routeMetadata;

export default function ${component.replace(/Screen$/, "")}Route() {
  return <${component} />;
}
`;
}

const LIBRARY_ROUTE = `import ExploreScreen from "@/client/showcase/ExploreScreen";
import { routeMetadata } from "@/client/lib/pageSeo";

export const generateMetadata = routeMetadata;

/** The component gallery, in development's sidebar. Delete \`(demos)\` when the app needs none of it. */
export default function LibraryRoute() {
  return <ExploreScreen screen="(demos)/library" />;
}
`;

/** List the new feature folders in the isolation check, which refuses one it does not know. */
export function writeFeaturePolicies(source: string, folders: string[]): string {
  const anchor = "const ALLOWED_DEPENDENCIES = {\n";
  if (!source.includes(anchor)) throw new Error("scripts/check-feature-isolation.js has no ALLOWED_DEPENDENCIES.");
  const entries = folders.map((folder) => `  ${JSON.stringify(folder)}: { allowed: [], reason: "One of the app's tabs." },\n`);
  return source.replace(anchor, () => anchor + entries.join(""));
}

const REWRITE_ROOTS = ["__tests__", "app", "client", "metro", "server", "test"];

/** Point imports and paths at the route files that moved out of `(tabs)`. */
function rewriteMovedRoutes(projectRoot: string, moved: string[]): void {
  if (moved.length === 0) return;
  const pattern = new RegExp(`\\(main\\)/\\(tabs\\)/(${moved.join("|")})(?![\\w-])`, "g");
  const walk = (folder: string) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const absolute = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules") walk(absolute);
      } else if (/\.[jt]sx?$/.test(entry.name)) {
        const source = fs.readFileSync(absolute, "utf8");
        const next = source.replace(pattern, "(main)/(pages)/$1");
        if (next !== source) fs.writeFileSync(absolute, next);
      }
    }
  };
  for (const root of REWRITE_ROOTS) {
    const absolute = path.join(projectRoot, root);
    if (fs.existsSync(absolute)) walk(absolute);
  }
}

/** The tab smoke flow, for tabs of the app's own. */
export function maestroTabsFlow(tabs: AppTab[]): string {
  const [first, ...rest] = tabs;
  return [
    "# Tab navigation smoke: every tab in `NAV_DESTINATIONS`",
    "# (client/features/navigation/navDestinations.ts) mounts. Tabs are selected by",
    "# their label, since the native tab bar's items carry no testID.",
    "appId: ${APP_ID}",
    "env:",
    "  APP_ID: com.example.template",
    "---",
    "- launchApp:",
    "    clearState: true",
    "",
    "- runFlow:",
    "    when:",
    "      visible:",
    "        id: \"onboarding-gate\"",
    "    commands:",
    "      - tapOn:",
    "          id: \"onboarding-skip-button\"",
    "",
    `# ${first.label}, the first tab.`,
    "- assertVisible:",
    "    id: \"first-tab-screen\"",
    ...rest.flatMap((tab) => [
      "",
      "- tapOn:",
      `    text: ${JSON.stringify(tab.label)}`,
      "    childOf:",
      "      text: \"Tab Bar\"",
      "- assertVisible:",
      `    id: "${tab.name === "media" ? "media-(disabled|error|auth-required)" : `${tab.name}-screen`}"`,
    ]),
    "",
  ].join("\n");
}

/** Point the smoke flows at the app's tabs. The gallery's own flow goes. */
function rewriteMaestroFlows(projectRoot: string, tabs: AppTab[]): void {
  const flows = path.join(projectRoot, ".maestro");
  if (!fs.existsSync(flows)) return;
  fs.writeFileSync(path.join(flows, "tabs.yml"), maestroTabsFlow(tabs));
  fs.rmSync(path.join(flows, "templates.yml"), { force: true });
  for (const name of fs.readdirSync(flows).filter((file) => file.endsWith(".yml"))) {
    const flow = path.join(flows, name);
    const source = fs.readFileSync(flow, "utf8");
    const next = source.replaceAll("explore-screen", "first-tab-screen").replaceAll("- assertVisible: \"Templates\"\n", "");
    if (next !== source) fs.writeFileSync(flow, next);
  }
}

/**
 * Whether the tab bar's PNGs can be drawn here: every icon already is, or
 * `rsvg-convert` is installed. The generator looks for it the same way.
 */
export function canDrawTabIcons(projectRoot: string, tabs: AppTab[]): boolean {
  const drawn = path.join(projectRoot, "assets", "icons", "tabs");
  if (tabs.every(({ icon }) => !icon || fs.existsSync(path.join(drawn, `${icon}@3x.png`)))) return true;
  const candidates = process.env.RSVG_CONVERT
    ? [process.env.RSVG_CONVERT]
    : ["rsvg-convert", "/opt/homebrew/bin/rsvg-convert", "/usr/local/bin/rsvg-convert"];
  return candidates.some((command) => spawnSync(command, ["--version"], { stdio: "ignore" }).status === 0);
}

export interface AppTabsResult {
  written: string[];
  moved: string[];
  /** Icon names now in `client/icons.json`: `gen` has to draw them. */
  iconsChanged: boolean;
}

/** Apply `tabs` to the project. The caller has checked them. */
export function applyAppTabs(projectRoot: string, tabs: AppTab[]): AppTabsResult {
  const at = (...parts: string[]) => path.join(projectRoot, ...parts);
  const written: string[] = [];
  const write = (relative: string, content: string) => {
    fs.mkdirSync(path.dirname(at(relative)), { recursive: true });
    fs.writeFileSync(at(relative), content);
    written.push(relative);
  };
  const tabsDir = "app/(main)/(tabs)";
  const pagesDir = "app/(main)/(pages)";

  const moved = pagesBeside(tabs).map((page) => page.name as string);
  for (const name of moved) {
    fs.mkdirSync(at(pagesDir), { recursive: true });
    fs.renameSync(at(tabsDir, `${name}.tsx`), at(pagesDir, `${name}.tsx`));
  }

  const folders: string[] = [];
  tabs.forEach((tab, index) => {
    if (isTemplatePage(tab)) return;
    const slug = slugOf(tab.label);
    const component = `${pascalOf(slug)}Screen`;
    // A folder of that name may be one of the template's own features.
    const folder = fs.existsSync(at("client/features", slug)) ? `${slug}-tab` : slug;
    folders.push(folder);
    write(`client/features/${folder}/${component}.tsx`, tabScreenSource(component, tab, index === tabs.length - 1));
    write(`${tabsDir}/${tab.name}.tsx`, routeSource(component, `@/client/features/${folder}/${component}`));
  });
  write("app/(main)/(demos)/library.tsx", LIBRARY_ROUTE);
  const policies = "scripts/check-feature-isolation.js";
  write(policies, writeFeaturePolicies(fs.readFileSync(at(policies), "utf8"), folders));

  const nav = "client/features/navigation/navDestinations.ts";
  write(nav, writeNavDestinations(fs.readFileSync(at(nav), "utf8"), tabs));

  const icons = [...new Set(tabs.flatMap((tab) => tab.icon ?? []))].sort();
  const manifestPath = at("client/icons.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as { icons: string[]; tabIcons: string[] };
  const nextIcons = [...new Set([...manifest.icons, ...icons])].sort();
  const iconsChanged = nextIcons.length !== manifest.icons.length || icons.join() !== [...manifest.tabIcons].sort().join();
  if (iconsChanged) {
    fs.writeFileSync(manifestPath, `${JSON.stringify({ icons: nextIcons, tabIcons: icons }, null, 2)}\n`);
  }

  rewriteMovedRoutes(projectRoot, moved);
  rewriteMaestroFlows(projectRoot, tabs);
  return { written, moved, iconsChanged };
}
