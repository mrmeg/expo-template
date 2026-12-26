#!/usr/bin/env node
/**
 * `expo-export-check`: fails when a finished `expo export` no longer holds code
 * the app needs.
 *
 * Tree shaking can drop a module that is imported only for its side effects, or
 * the part of a package reached through a barrel, and nothing else notices:
 * Jest and `tsc` never see the export. Each check names a string the kept code
 * must have left in the client JavaScript of one platform.
 *
 * Everything uncertain fails: no folder, no JavaScript, no checks, a file that
 * cannot be read, a marker that could match something other than its module.
 */

const fs = require("fs");
const path = require("path");

const DEFAULT_EXPORT_DIR = "dist";
const DEFAULT_CONFIG = "export-checks.json";
const MIN_MARKER_LENGTH = 8;
const CHECK_KEYS = ["name", "marker", "fix"];

const DEFAULT_FIX =
  "Import the module in a way tree shaking keeps (call something it exports, or `require` it inside a function that runs), then export again. If the package only reworded the string, pick a new marker.";

const USAGE = `Usage: expo-export-check [export folder] [--config <file>] [--platform <name>]

Fails unless every marker in the config is in the client JavaScript of a finished
\`expo export\`.

  export folder       What \`expo export --output-dir\` wrote (default: ${DEFAULT_EXPORT_DIR})
  --config <file>     The checks (default: ${DEFAULT_CONFIG})
  --platform <name>   Run only this platform's checks (repeatable), for a job that
                      exports fewer platforms than the config lists
  -h, --help          Show this`;

/**
 * @typedef {{ name: string, marker: string, fix?: string }} ExportCheck
 * @typedef {ExportCheck & { platform: string, files: string[] }} ExportCheckResult
 */

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Why a string cannot be trusted as a marker, or `null`.
 *
 * @param {string} marker
 */
function markerProblem(marker) {
  if (marker.trim().length < MIN_MARKER_LENGTH) {
    return `is shorter than ${MIN_MARKER_LENGTH} characters, so it could match unrelated code`;
  }
  // Minifiers rewrite quotes and escapes, and Hermes stores non-ASCII as UTF-16.
  if (!/^[ -~]+$/.test(marker) || /["'`\\]/.test(marker)) {
    return "must be plain ASCII without quotes or backslashes, which a build rewrites";
  }
  // `sdk.startTracing()` keeps the name at the call after the module is gone.
  if (/^[\w$]+$/.test(marker)) {
    return "looks like an identifier, which can stay at an import site after its module is gone; use text with a space, dot, dash or slash";
  }
  return null;
}

/**
 * The checks to run, flattened. Throws on anything that would weaken the guard.
 *
 * @param {unknown} checks
 * @param {string[] | undefined} platforms
 * @returns {(ExportCheck & { platform: string })[]}
 */
function selectChecks(checks, platforms) {
  if (!isObject(checks)) {
    throw new Error('The checks must be an object of platform to list, such as { "web": [{ "name": "…", "marker": "…" }] }.');
  }
  const selected = [];
  for (const [platform, list] of Object.entries(checks)) {
    // It names a folder, so "" or ".." would read bundles of other platforms.
    if (!/^[a-z]+$/.test(platform)) throw new Error(`"${platform}" is not a platform: use web, ios or android.`);
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error(`"${platform}" has no checks: list at least one, or remove it.`);
    }
    const names = new Set();
    const markers = new Set();
    for (const [index, check] of list.entries()) {
      const at = `${platform}[${index}]`;
      if (!isObject(check)) throw new Error(`${at} must be an object with "name" and "marker".`);
      const { name, marker, fix } = check;
      if (typeof name !== "string" || !name.trim()) throw new Error(`${at} needs a "name".`);
      if (typeof marker !== "string") throw new Error(`${at} (${name}) needs a "marker" string.`);
      if (fix !== undefined && typeof fix !== "string") throw new Error(`${at} (${name}): "fix" must be a string.`);
      const unknown = Object.keys(check).find((key) => !CHECK_KEYS.includes(key));
      if (unknown) throw new Error(`${at} (${name}) has an unknown key "${unknown}". Expected: ${CHECK_KEYS.join(", ")}.`);
      const problem = markerProblem(marker);
      if (problem) throw new Error(`${at} (${name}): marker ${JSON.stringify(marker)} ${problem}.`);
      if (names.has(name) || markers.has(marker)) {
        throw new Error(`${at} (${name}) repeats another ${platform} check's name or marker.`);
      }
      names.add(name);
      markers.add(marker);
      if (!platforms || platforms.includes(platform)) selected.push({ platform, name, marker, fix });
    }
  }
  const missing = platforms?.find((platform) => !Object.hasOwn(checks, platform));
  if (missing !== undefined) throw new Error(`There are no checks for platform "${missing}".`);
  if (selected.length === 0) throw new Error("There are no checks to run.");
  return selected;
}

/**
 * One platform's client bundles. With server output, Expo puts the web ones
 * under `client/`; otherwise, and for iOS and Android, they are at the root.
 * Nothing else is read, so server bundles, source maps, precompressed copies and
 * files from `public/` cannot satisfy a check.
 *
 * @param {string} exportDir
 * @param {string} platform
 * @returns {{ file: string, contents: Buffer }[]}
 */
function readClientBundles(exportDir, platform) {
  const folders = ["client", ""]
    .map((root) => path.join(exportDir, root, "_expo", "static", "js", platform))
    .filter((folder) => fs.existsSync(folder));
  const bundles = folders.flatMap((folder) =>
    fs
      .readdirSync(folder, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.(js|hbc)$/.test(file))
      .map((file) => path.join(folder, file))
  );
  if (bundles.length === 0) {
    throw new Error(
      `No ${platform} JavaScript in ${exportDir}: expected _expo/static/js/${platform} there or under client/. Pass the folder a finished \`expo export\` for ${platform} wrote.`
    );
  }
  return bundles.map((file) => ({
    file: path.relative(exportDir, file).split(path.sep).join("/"),
    contents: fs.readFileSync(file),
  }));
}

/**
 * Looks for every marker in the client JavaScript of its own platform. Throws
 * when it cannot tell: a bad folder, bad checks, or an unreadable file.
 *
 * @param {{ exportDir: string, checks: unknown, platforms?: string[] }} options
 * @returns {{ ok: boolean, results: ExportCheckResult[] }}
 */
function checkExport({ exportDir, checks, platforms }) {
  const selected = selectChecks(checks, platforms);
  /** @type {Map<string, ReturnType<typeof readClientBundles>>} */
  const bundles = new Map();
  for (const { platform } of selected) {
    if (!bundles.has(platform)) bundles.set(platform, readClientBundles(exportDir, platform));
  }
  const results = selected.map((check) => ({
    ...check,
    files: (bundles.get(check.platform) ?? [])
      .filter(({ contents }) => contents.includes(check.marker))
      .map(({ file }) => file),
  }));
  return { ok: results.every(({ files }) => files.length > 0), results };
}

/** @param {string[]} argv */
function parseArgs(argv) {
  /** @type {string | undefined} */
  let exportDir;
  let config = DEFAULT_CONFIG;
  /** @type {string[]} */
  const platforms = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--config" || arg === "--platform") {
      const value = argv[(index += 1)];
      if (!value || value.startsWith("-")) throw new Error(`${arg} needs a value.\n\n${USAGE}`);
      if (arg === "--config") config = value;
      else platforms.push(value);
    } else if (arg.startsWith("-") || exportDir !== undefined) {
      throw new Error(`Unknown argument "${arg}".\n\n${USAGE}`);
    } else {
      exportDir = arg;
    }
  }
  return { exportDir: exportDir ?? DEFAULT_EXPORT_DIR, config, platforms: platforms.length ? platforms : undefined };
}

/** @param {string} file @returns {unknown} */
function readConfig(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read the checks from ${file}: ${error instanceof Error ? error.message : error}`);
  }
}

/** @param {string[]} argv @returns {number} the exit code */
function main(argv) {
  if (argv.includes("-h") || argv.includes("--help")) {
    console.log(USAGE);
    return 0;
  }
  try {
    const { exportDir, config, platforms } = parseArgs(argv);
    const { ok, results } = checkExport({ exportDir, checks: readConfig(config), platforms });
    for (const { platform, name, marker, fix, files } of results) {
      if (files.length > 0) {
        const more = files.length > 1 ? ` and ${files.length - 1} more` : "";
        console.log(`ok    ${platform}  ${name}  (${files[0]}${more})`);
      } else {
        console.error(`FAIL  ${platform}  ${name}: ${JSON.stringify(marker)} is not in the ${platform} JavaScript`);
        console.error(`      ${fix ?? DEFAULT_FIX}`);
      }
    }
    const missing = results.filter(({ files }) => files.length === 0).length;
    if (ok) console.log(`expo-export-check: all ${results.length} found in ${exportDir}`);
    else console.error(`expo-export-check: ${missing} of ${results.length} missing from ${exportDir}`);
    return ok ? 0 : 1;
  } catch (error) {
    console.error(`expo-export-check: ${error instanceof Error ? error.message : error}`);
    return 1;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { checkExport };
