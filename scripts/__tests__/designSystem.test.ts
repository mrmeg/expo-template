/**
 * The Claude design system producer (`scripts/design-system`, run as
 * `bun run design-system:build` and `bun run design-system:preview`).
 *
 * The artifact it feeds is re-synced by hand a few times a month, long enough
 * apart for the kit to move under it: a renamed declaration, an import esbuild
 * cannot resolve for web, a tsconfig that turns the bundle strict. These run
 * the real build so that shows up in the PR that causes it, not at the next
 * sync. Jest does not load `.mjs`, so each case runs the real file in Node.
 */
import { spawnSync } from "child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const root = join(__dirname, "..", "..");
const producer = join(root, "scripts", "design-system");
const components = JSON.parse(readFileSync(join(producer, "components.json"), "utf8")) as string[];
const uiVersion = (JSON.parse(readFileSync(join(root, "packages", "ui", "package.json"), "utf8")) as { version: string }).version;

// A real esbuild and tsc run each; a shared CI runner or a loaded laptop can
// take most of a minute over one.
const BUILD_TIMEOUT = 300_000;

function run(script: "build.mjs" | "preview.mjs", args: string[]) {
  const result = spawnSync("node", [join(producer, script), ...args], { cwd: root, encoding: "utf8" });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, output: `${result.stdout}${result.stderr}` };
}

const scratch = mkdtempSync(join(tmpdir(), "design-system-test-"));
const built = join(scratch, "built");
const read = (dir: string, file: string) => readFileSync(join(dir, "project", file), "utf8");

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

describe("design-system:build", () => {
  let first: ReturnType<typeof run>;

  beforeAll(() => {
    first = run("build.mjs", ["--out", built, "--ref", "dev@0123abcd"]);
  }, BUILD_TIMEOUT);

  it("writes the bundle and the types in the artifact's layout, and nothing else", () => {
    expect([first.status, first.stderr.replace(/^.*warning:.*\n/gm, "")]).toEqual([0, ""]);
    expect(existsSync(join(built, "project", "components", "bundle.js"))).toBe(true);
    expect(existsSync(join(built, "project", "components", "index.d.ts"))).toBe(true);
    // tokens.json is the artifact's own file restamped, so there is none without a read-back.
    expect(existsSync(join(built, "project", "tokens.json"))).toBe(false);
  });

  it("prints the export count and the two checks on what a script tag cannot hold", () => {
    expect(first.stdout).toContain(`design-system:build: dev@0123abcd, @mrmeg/expo-ui ${uiVersion}`);
    expect(first.stdout).toMatch(/components\/bundle\.js\s+\d+ bytes, \d+ exports, has <\/script false, has <!-- false/);
    expect(first.stdout).toContain("Nothing was published.");
  });

  it("opens the bundle with the header the page parses, naming every component", () => {
    const [header, code] = read(built, "components/bundle.js").split("\n", 2);
    const parsed = JSON.parse(header.replace(/^\/\* @ds-bundle: /, "").replace(/ \*\/$/, "")) as {
      format: number;
      namespace: string;
      components: { name: string }[];
    };

    expect(parsed.format).toBe(4);
    expect(parsed.namespace).toBe("ExpoUI");
    expect(parsed.components.map((component) => component.name)).toEqual(components);
    // Not `"use strict";var ExpoUI=`: the root tsconfig is strict, and a strict
    // bundle would run every sloppy-mode dependency in strict mode.
    expect(code.startsWith("var ExpoUI=")).toBe(true);
  });

  it("gives each component a section of the types, then Glass, Looks and Contrast", () => {
    const types = read(built, "components/index.d.ts");
    const sections = [...types.matchAll(/^\/\/ ── (\S+) \(/gm)].map((match) => match[1]);

    expect(types.split("\n", 1)[0]).toContain(`packages/ui/src at 0123abcd, @mrmeg/expo-ui ${uiVersion};`);
    expect(sections).toEqual([...components.filter((name) => name !== "Glass"), "Glass", "Looks", "Contrast"]);
    expect(types).not.toMatch(/^import /m);
    // What the gathered sections take out of wider files.
    expect(types).toContain("export type SansPreset = ");
    expect(types).toContain("export type TreatmentOverrides = {");
    expect(types).toMatch(/type ThemeStoreContrastFields = \{\n(.*\n)+? {4}userContrast: ContrastPreference;/);
    expect(types).toMatch(/type UseThemeContrastFields = \{\n(.*\n)+? {4}contrast: ResolvedContrast;\n {4}currentContrast: ContrastPreference;/);
  });

  it("with --live, says what changed since the read-back and holds tokens.json to the bundle", () => {
    const live = join(scratch, "live");
    mkdirSync(join(live, "project", "components"), { recursive: true });
    // A published bundle with one export this build no longer has, and types
    // whose Button section has since changed.
    writeFileSync(join(live, "project", "components", "bundle.js"), `${read(built, "components/bundle.js")}\nExpoUI.RetiredThing=1;`);
    writeFileSync(
      join(live, "project", "components", "index.d.ts"),
      read(built, "components/index.d.ts").replace("export type ButtonSize", "export type OldButtonSize"),
    );
    writeFileSync(
      join(live, "project", "tokens.json"),
      `${JSON.stringify({
        name: "@mrmeg/expo-ui",
        meta: { source: "github", repo: "mrmeg/expo-template", ref: "dev@00000000", version: "0.0.1", synced: "2020-01-01" },
        color: {
          themes: [{ id: "light" }, { id: "dark" }, { id: "light-accessible" }, { id: "dark-accessible" }],
          tokens: [
            { name: "c-background", value: { light: "#010203", dark: "{ink}" }, usage: "kept" },
            { name: "ink", value: "#040506" },
            { name: "c-retired", value: "#000000" },
          ],
        },
      }, null, 2)}\n`,
    );

    const out = join(scratch, "resync");
    const result = run("build.mjs", ["--out", out, "--live", live, "--ref", "dev@0123abcd", "--synced", "2026-12-18"]);

    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/components\/bundle\.js\s+\d+ bytes published, \d+ built; exports \d+ to \d+; removed RetiredThing/);
    expect(result.stdout).toMatch(/components\/index\.d\.ts\s+changed Button\n/);
    expect(result.stdout).toMatch(/tokens\.json\s+meta restamped: ref dev@00000000 to dev@0123abcd, version 0\.0\.1 to \S+, synced 2020-01-01 to 2026-12-18, components/);
    expect(result.stdout).toMatch(/tokens\.json: c-background in light is #010203; the bundle has \S+/);
    expect(result.stdout).toMatch(/tokens\.json: c-background in dark is #040506; the bundle has \S+/);
    expect(result.stdout).toContain("tokens.json: c-retired is not a theme color in the bundle any more");
    expect(result.stdout).toContain("tokens.json: c-foreground is a theme color in the bundle and not a token");
    expect(result.stderr).toMatch(/tokens\.json disagrees with the bundle in \d+ places/);

    // The file is still written, restamped, with everything typed by hand kept.
    const tokens = JSON.parse(read(out, "tokens.json")) as {
      meta: { repo: string; ref: string; version: string; synced: string; components: Record<string, string> };
      color: { tokens: { usage?: string }[] };
    };
    expect(tokens.meta).toMatchObject({ repo: "mrmeg/expo-template", ref: "dev@0123abcd", version: uiVersion, synced: "2026-12-18" });
    expect(Object.keys(tokens.meta.components)).toEqual(components);
    expect(tokens.meta.components.Button).toBe("packages/ui/src/components/Button.tsx");
    expect(tokens.color.tokens[0].usage).toBe("kept");
  }, BUILD_TIMEOUT);

  it("refuses arguments it cannot act on before building anything", () => {
    expect(run("build.mjs", []).output).toContain("--out <dir> is required");
    expect(run("build.mjs", ["--out", built, "--publish"]).output).toContain("unknown argument \"--publish\"");
    expect(run("build.mjs", ["--out", built, "--ref", "40b097cd"]).output).toContain("--ref must look like dev@40b097cd");
    expect(run("build.mjs", ["--out", built, "--synced", "Dec 18"]).output).toContain("--synced must be YYYY-MM-DD");
    expect(run("build.mjs", ["--out", built, "--live", join(scratch, "nowhere")]).output).toContain("has no project/ folder");
    for (const args of [[], ["--out", built, "--publish"], ["--out", built, "--ref", "40b097cd"]]) {
      expect(run("build.mjs", args).status).toBe(1);
    }
    expect(run("build.mjs", ["--help"]).status).toBe(0);
  });
});

describe("design-system:preview", () => {
  const from = join(scratch, "artifact");
  const card = "<!-- @dsCard group=\"Controls\" height=210 -->\n<div id=\"root\"></div>\n<script>mount();</script>\n";

  beforeAll(() => {
    for (const file of ["components/lib/react.js", "components/lib/react-dom.js", "components/bundle.js", "fonts/allo-sharp-latin.woff2"]) {
      mkdirSync(join(from, "project", file, ".."), { recursive: true });
      writeFileSync(join(from, "project", file), "");
    }
    mkdirSync(join(from, "project", "components", "Button"), { recursive: true });
    writeFileSync(join(from, "project", "components", "Button", "preview.html"), card);
    // A card the bundle does not draw: the brand cover reads token variables
    // only the artifact page defines, so it is not part of the default run.
    mkdirSync(join(from, "project", "components", "Cover"), { recursive: true });
    writeFileSync(join(from, "project", "components", "Cover", "preview.html"), "<!-- @dsCard height=300 -->\n<div></div>\n");
  });

  it("wraps each bundled component's card in a page per theme", () => {
    const out = join(scratch, "pages-out");
    const result = run("preview.mjs", ["--from", from, "--out", out, "--pages-only"]);

    expect([result.status, result.stderr]).toEqual([0, ""]);
    expect(result.stdout).toContain("1 card in 4 themes");
    expect(existsSync(join(out, "pages", "Cover-light.html"))).toBe(false);

    const page = readFileSync(join(out, "pages", "Button-dark-accessible.html"), "utf8");
    expect(page).toContain("<html data-theme=\"dark\" data-contrast=\"more\">");
    expect(page).toMatch(/<script src="file:\/\/.*\/project\/components\/lib\/react\.js"><\/script><script src="file:\/\/.*\/react-dom\.js"><\/script><script src="file:\/\/.*\/project\/components\/bundle\.js"><\/script>/);
    expect(page).toContain("ExpoUI.getThemeCssVariables()");
    // The card's own markup, without the comment only the page reads.
    expect(page).toContain("<body><div id=\"root\"></div>\n<script>mount();</script>\n</body>");
    expect(page).not.toContain("@dsCard");
  });

  it("draws with another bundle, and only the cards and themes asked for", () => {
    const out = join(scratch, "pages-new");
    const bundle = join(scratch, "new-bundle.js");
    writeFileSync(bundle, "");
    const result = run("preview.mjs", ["--from", from, "--out", out, "--bundle", bundle, "--only", "Button", "--themes", "light", "--pages-only"]);

    expect(result.status).toBe(0);
    expect(readFileSync(join(out, "pages", "Button-light.html"), "utf8")).toMatch(/<script src="file:\/\/.*\/new-bundle\.js"><\/script>/);
    expect(existsSync(join(out, "pages", "Button-dark.html"))).toBe(false);
  });

  it("names what is missing instead of drawing blank cards", () => {
    expect(run("preview.mjs", ["--from", from, "--out", scratch, "--only", "Dialog", "--pages-only"]).output).toMatch(/Dialog\/preview\.html is missing/);
    expect(run("preview.mjs", ["--from", from, "--out", scratch, "--themes", "sepia", "--pages-only"]).output).toContain("unknown theme \"sepia\"");
    expect(run("preview.mjs", ["--from", join(scratch, "nowhere"), "--out", scratch]).output).toContain("has no project/ folder");
    expect(run("preview.mjs", ["--out", scratch]).status).toBe(1);
  });
});
