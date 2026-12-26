/**
 * @jest-environment node
 */
/* global require, process, describe, it, expect, beforeEach, afterEach */
/**
 * `expo-export-check` against small export folders. A guard that passes when it
 * should not is worse than none, so most of these pin a failure: what must not
 * satisfy a check, and what must stop the run.
 *
 * The folders are written to a temp directory because `.gitignore` drops any
 * `dist/`, which would leave committed fixtures out of CI.
 */

const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const { checkExport } = require("../export-check");

const CLI = require.resolve("../export-check.js");
const MARKER = "plural rules: unknown locale";
const CHECK = { name: "Plural rules", marker: MARKER };
const WITH_MARKER = `var a="x";throw new Error("${MARKER}");`;
const WITHOUT_MARKER = 'var a="x";';

let root;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "export-check-"));
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

function write(files) {
  for (const [file, contents] of Object.entries(files)) {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
}

const check = (checks, options = {}) => checkExport({ exportDir: path.join(root, "dist"), checks, ...options });

function cli(...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: "utf8" });
  return { status, stdout, stderr };
}

describe("finding a marker", () => {
  it("reads web bundles under client/ (server output) and names the chunk", () => {
    write({
      "dist/client/_expo/static/js/web/entry-1.js": WITHOUT_MARKER,
      "dist/client/_expo/static/js/web/lazy/plural-2.js": WITH_MARKER,
    });
    const { ok, results } = check({ web: [CHECK] });
    expect(ok).toBe(true);
    expect(results[0].files).toEqual(["client/_expo/static/js/web/lazy/plural-2.js"]);
  });

  it("reads web bundles at the root (static and single output)", () => {
    write({ "dist/_expo/static/js/web/entry-1.js": WITH_MARKER });
    expect(check({ web: [CHECK] }).ok).toBe(true);
  });

  it("finds a string inside Hermes bytecode", () => {
    const bytecode = Buffer.concat([Buffer.from([0xc6, 0x1f, 0xbc, 0x03, 0xff]), Buffer.from(MARKER), Buffer.from([0, 0xfe])]);
    write({ "dist/_expo/static/js/ios/entry-1.hbc": bytecode });
    expect(check({ ios: [CHECK] }).ok).toBe(true);
  });

  it("reports a missing marker without hiding the ones it found", () => {
    write({ "dist/_expo/static/js/web/entry-1.js": WITH_MARKER });
    const { ok, results } = check({ web: [CHECK, { name: "Tracing", marker: "sentry.not_here" }] });
    expect(ok).toBe(false);
    expect(results.map(({ name, files }) => [name, files.length])).toEqual([["Plural rules", 1], ["Tracing", 0]]);
  });
});

describe("what cannot satisfy a client check", () => {
  it.each([
    ["the server bundle", "dist/server/_expo/functions/api/x+api.js"],
    ["a source map", "dist/client/_expo/static/js/web/entry-1.js.map"],
    ["a precompressed copy", "dist/client/_expo/static/js/web/entry-1.js.br"],
    ["a file copied from public/", "dist/client/worker.js"],
    ["rendered HTML", "dist/client/index.html"],
    ["another platform's bundle", "dist/_expo/static/js/ios/entry-1.hbc"],
  ])("%s", (_label, file) => {
    write({ "dist/client/_expo/static/js/web/entry-1.js": WITHOUT_MARKER, [file]: WITH_MARKER });
    expect(check({ web: [CHECK] }).ok).toBe(false);
  });
});

describe("an export it cannot judge", () => {
  it("throws for a missing folder, an empty one, and the server half", () => {
    expect(() => check({ web: [CHECK] })).toThrow("No web JavaScript");
    write({ "dist/server/_expo/functions/api/x+api.js": WITH_MARKER });
    fs.mkdirSync(path.join(root, "dist/client/_expo/static/js/web"), { recursive: true });
    expect(() => check({ web: [CHECK] })).toThrow("No web JavaScript");
    expect(() => check({ web: [CHECK] }, { exportDir: path.join(root, "dist/server") })).toThrow("No web JavaScript");
  });

  it("throws when one listed platform was not exported", () => {
    write({ "dist/_expo/static/js/web/entry-1.js": WITH_MARKER });
    expect(() => check({ web: [CHECK], ios: [CHECK] })).toThrow("No ios JavaScript");
    expect(check({ web: [CHECK], ios: [CHECK] }, { platforms: ["web"] }).ok).toBe(true);
  });

  it("throws for a bundle it cannot read, even when another holds the marker", () => {
    write({ "dist/_expo/static/js/web/entry-1.js": WITH_MARKER });
    fs.symlinkSync(path.join(root, "gone.js"), path.join(root, "dist/_expo/static/js/web/lazy-2.js"));
    expect(() => check({ web: [CHECK] })).toThrow("ENOENT");
  });
});

describe("checks that would weaken the guard", () => {
  beforeEach(() => write({ "dist/_expo/static/js/web/entry-1.js": WITH_MARKER }));

  it.each([
    ["no platforms", {}, "no checks to run"],
    ["a list instead of an object", [CHECK], "object of platform to list"],
    ["an empty platform", { web: [] }, "has no checks"],
    ["a platform that is not a folder name", { "": [CHECK] }, "is not a platform"],
    ["a check without a marker", { web: [{ name: "x" }] }, 'needs a "marker"'],
    ["a check without a name", { web: [{ marker: MARKER }] }, 'needs a "name"'],
    ["an unknown key", { web: [{ ...CHECK, absent: "z" }] }, 'unknown key "absent"'],
    ["the same marker twice", { web: [CHECK, { ...CHECK, name: "Copy" }] }, "repeats another"],
    ["an empty marker", { web: [{ name: "x", marker: "" }] }, "shorter than 8"],
    ["a blank marker", { web: [{ name: "x", marker: "          " }] }, "shorter than 8"],
    ["an identifier", { web: [{ name: "x", marker: "browserTracingIntegration" }] }, "looks like an identifier"],
    ["a quoted marker", { web: [{ name: "x", marker: 'throw "plural rules"' }] }, "plain ASCII"],
    ["a non-ASCII marker", { web: [{ name: "x", marker: "règles plurielles" }] }, "plain ASCII"],
  ])("throws for %s", (_label, checks, message) => {
    expect(() => check(checks)).toThrow(message);
  });

  it("throws for a platform with no checks", () => {
    expect(() => check({ web: [CHECK] }, { platforms: ["ios"] })).toThrow('no checks for platform "ios"');
    expect(() => check({ web: [CHECK] }, { platforms: [] })).toThrow("no checks to run");
  });
});

describe("the command", () => {
  const config = (checks) => write({ "export-checks.json": JSON.stringify(checks) });

  it("exits 0 with its defaults and names where each marker is", () => {
    write({ "dist/_expo/static/js/web/entry-1.js": WITH_MARKER });
    config({ web: [CHECK] });
    const { status, stdout } = cli();
    expect(status).toBe(0);
    expect(stdout).toContain("ok    web  Plural rules  (_expo/static/js/web/entry-1.js)");
  });

  it("exits 1 naming every missing check and what to do", () => {
    write({ "out/_expo/static/js/web/entry-1.js": WITHOUT_MARKER });
    write({ "checks.json": JSON.stringify({ web: [CHECK, { name: "Canvas", marker: "canvas not ready", fix: "Load it in setup." }] }) });
    const { status, stderr } = cli("out", "--config", "checks.json");
    expect(status).toBe(1);
    expect(stderr).toContain(`Plural rules: "${MARKER}" is not in the web JavaScript`);
    expect(stderr).toContain("Import the module in a way tree shaking keeps");
    expect(stderr).toContain("Canvas");
    expect(stderr).toContain("Load it in setup.");
    expect(stderr).toContain("2 of 2 missing");
  });

  it("exits 1 for a missing config, invalid JSON, a wrong folder and unknown arguments", () => {
    write({ "dist/_expo/static/js/web/entry-1.js": WITH_MARKER });
    expect(cli()).toMatchObject({ status: 1, stderr: expect.stringContaining("Cannot read the checks") });
    write({ "export-checks.json": "{" });
    expect(cli()).toMatchObject({ status: 1, stderr: expect.stringContaining("Cannot read the checks") });
    config({ web: [CHECK] });
    expect(cli("nowhere")).toMatchObject({ status: 1, stderr: expect.stringContaining("No web JavaScript in nowhere") });
    expect(cli("dist", "extra").status).toBe(1);
    expect(cli("--confg", "x").status).toBe(1);
    expect(cli("--platform").status).toBe(1);
  });
});
