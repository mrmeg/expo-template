#!/usr/bin/env node
/**
 * Draw the Claude design system's component cards with a bundle that is not
 * published yet, so a build can be looked at before it goes anywhere.
 *
 * The Design System page gives each `preview.html` a document that already
 * holds React, the bundle and the theme's CSS variables. This writes that
 * document around every card, in four themes, and screenshots each page with
 * headless Chrome. Compare a run against the published bundle with a run
 * against the new one; a card that throws shows the error in red.
 *
 * Usage:
 *   bun run design-system:preview -- --from <dir> --out <dir> [--bundle <file>] [--only <names>] [--themes <ids>] [--pages-only]
 *
 * docs/design-system-sync.md has the whole sync.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/**
 * The page's four themes. An accessible theme is the kit's `more` contrast on
 * the same scheme; the bundle's entry reads either spelling.
 */
const THEMES = {
  light: "data-theme=\"light\" data-contrast=\"standard\"",
  dark: "data-theme=\"dark\" data-contrast=\"standard\"",
  "light-accessible": "data-theme=\"light\" data-contrast=\"more\"",
  "dark-accessible": "data-theme=\"dark\" data-contrast=\"more\"",
};

const CARD_WIDTH = 480;
const CARD_HEIGHT = 120;
/** Room for the 20px padding a card's own markup adds above and below. */
const HEIGHT_MARGIN = 40;
const MAC_CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const USAGE = `
Usage:
  bun run design-system:preview -- --from <dir> --out <dir> [options]

Wraps each component's preview.html in a page that loads React and a bundle,
and screenshots it in every theme with headless Chrome. Publishes nothing.

Options:
  --from <dir>       A folder holding the artifact's files: project/components/
                     <Name>/preview.html, project/components/lib/react.js and
                     react-dom.js, project/fonts/allo-sharp-latin.woff2. Required
  --out <dir>        Where the pages (pages/) and the PNGs go. Required
  --bundle <file>    The bundle to draw with. Default: the one under --from
  --only <names>     Comma-separated component names. Default: every component
                     in scripts/design-system/components.json that has a preview
  --themes <ids>     Comma-separated: ${Object.keys(THEMES).join(", ")}. Default: all
  --pages-only       Write the pages and take no screenshots
  -h, --help         Usage info

Chrome is $CHROME_PATH, else ${MAC_CHROME}.
`;

function fail(message) {
  console.error(`design-system:preview: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const options = {};
  const valued = new Set(["--from", "--out", "--bundle", "--only", "--themes"]);
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "-h" || arg === "--help") {
      console.log(USAGE);
      process.exit(0);
    }
    if (arg === "--pages-only") {
      options.pagesOnly = true;
      continue;
    }
    if (!valued.has(arg)) fail(`unknown argument "${arg}"\n${USAGE}`);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) fail(`${arg} needs a value\n${USAGE}`);
    options[arg.slice(2)] = value;
    index += 1;
  }
  if (!options.from || !options.out) fail(`--from <dir> and --out <dir> are required\n${USAGE}`);
  return options;
}

const shown = (path) => {
  const fromHere = relative(process.cwd(), path);
  return fromHere.startsWith("..") ? path : fromHere || ".";
};

/** `<!-- @dsCard group="Controls" height=210 -->` is line 1 of every preview. */
function readCard(path) {
  const source = readFileSync(path, "utf8");
  const newline = source.indexOf("\n");
  const [header, body] = [source.slice(0, newline), source.slice(newline + 1)];
  if (!header.startsWith("<!-- @dsCard")) fail(`${shown(path)} does not start with its @dsCard comment`);
  const size = (name, fallback) => Number(new RegExp(`\\b${name}=(\\d+)`).exec(header)?.[1] ?? fallback);
  return { body, width: size("width", CARD_WIDTH), height: size("height", CARD_HEIGHT) };
}

function page({ body, attributes, urls }) {
  return `<!doctype html><html ${attributes}><head><meta charset="utf-8">
<style>@font-face{font-family:"Allo Sharp";src:url(${urls.font}) format("woff2");font-weight:400 700}:root{--font-sans:"Allo Sharp",system-ui,sans-serif}</style>
<script>addEventListener("error",(event)=>{const note=document.createElement("pre");note.style.cssText="margin:8px;color:#b91c1c;white-space:pre-wrap;font:12px/1.4 monospace";note.textContent="Error: "+event.message;(document.body||document.documentElement).appendChild(note);});</script>
<script src="${urls.react}"></script><script src="${urls.reactDom}"></script><script src="${urls.bundle}"></script>
<script>{const style=document.createElement("style");style.textContent=ExpoUI.getThemeCssVariables();document.head.appendChild(style);}</script>
</head><body>${body}</body></html>
`;
}

function screenshot(chrome, profile, { pagePath, pngPath, width, height }) {
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--hide-scrollbars",
    // Without it the kit's entrance animations never finish under virtual time.
    "--force-prefers-reduced-motion",
    `--user-data-dir=${profile}`,
    "--allow-file-access-from-files",
    "--virtual-time-budget=4000",
    `--window-size=${width},${height + HEIGHT_MARGIN}`,
    `--screenshot=${pngPath}`,
    pathToFileURL(pagePath).href,
  ];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      execFileSync(chrome, args, { stdio: "ignore", timeout: 60_000 });
    } catch {
      // A loaded machine times a launch out now and then; the next one is clean.
    }
    if (existsSync(pngPath)) return true;
  }
  return false;
}

const options = parseArgs(process.argv.slice(2));
const project = join(resolve(options.from), "project");
const outDir = resolve(options.out);
if (!existsSync(project)) fail(`--from ${options.from} has no project/ folder`);

const files = {
  react: join(project, "components", "lib", "react.js"),
  reactDom: join(project, "components", "lib", "react-dom.js"),
  font: join(project, "fonts", "allo-sharp-latin.woff2"),
  bundle: options.bundle ? resolve(options.bundle) : join(project, "components", "bundle.js"),
};
for (const path of Object.values(files)) {
  if (!existsSync(path)) fail(`${shown(path)} is missing`);
}
const urls = Object.fromEntries(Object.entries(files).map(([name, path]) => [name, pathToFileURL(path).href]));

const themes = (options.themes ?? Object.keys(THEMES).join(",")).split(",");
for (const theme of themes) {
  if (!(theme in THEMES)) fail(`unknown theme "${theme}"; expected ${Object.keys(THEMES).join(", ")}`);
}

const previewPath = (name) => join(project, "components", name, "preview.html");
const bundled = JSON.parse(readFileSync(join(here, "components.json"), "utf8"));
const names = options.only ? options.only.split(",") : bundled.filter((name) => existsSync(previewPath(name)));
for (const name of names) {
  if (!existsSync(previewPath(name))) fail(`${shown(previewPath(name))} is missing`);
}
if (names.length === 0) fail(`no preview.html under ${shown(join(project, "components"))}`);

const chrome = process.env.CHROME_PATH ?? MAC_CHROME;
if (!options.pagesOnly && !existsSync(chrome)) fail(`no Chrome at ${chrome}; set CHROME_PATH, or pass --pages-only and open the pages yourself`);

mkdirSync(join(outDir, "pages"), { recursive: true });
const profile = options.pagesOnly ? undefined : mkdtempSync(join(tmpdir(), "design-system-preview-"));
const missing = [];
try {
  for (const name of names) {
    const card = readCard(previewPath(name));
    for (const theme of themes) {
      const pagePath = join(outDir, "pages", `${name}-${theme}.html`);
      writeFileSync(pagePath, page({ body: card.body, attributes: THEMES[theme], urls }));
      if (options.pagesOnly) continue;
      const pngPath = join(outDir, `${name}-${theme}.png`);
      rmSync(pngPath, { force: true });
      if (!screenshot(chrome, profile, { pagePath, pngPath, width: card.width, height: card.height })) missing.push(`${name}-${theme}`);
    }
  }
} finally {
  if (profile) rmSync(profile, { recursive: true, force: true });
}

const count = names.length * themes.length;
console.log(`design-system:preview: ${names.length} card${names.length === 1 ? "" : "s"} in ${themes.length} theme${themes.length === 1 ? "" : "s"} with ${shown(files.bundle)}`);
console.log(options.pagesOnly ? `  ${count} pages under ${shown(join(outDir, "pages"))}; no screenshots taken` : `  ${count - missing.length} of ${count} screenshots under ${shown(outDir)}`);
if (missing.length) fail(`Chrome wrote no screenshot for ${missing.join(", ")}`);
