/**
 * The repo-only `@mrmeg/source` export condition.
 *
 * `@mrmeg/expo-ui`, `@mrmeg/expo-media`, `@mrmeg/expo-purchases`,
 * `@mrmeg/expo-analytics`, `@mrmeg/ops` and `@mrmeg/email` list it
 * first in each `exports` entry, pointing at `src`; tsconfig.json, Metro, and
 * Jest enable it, so the template builds and tests the workspace sources through
 * the same export maps consumers resolve. These pin both halves of that:
 *
 * - with the condition on, every module a subpath pattern exposes resolves to a
 *   source file that exists. Metro takes an export target literally — no
 *   extension or platform probing — so a `.ts` module under a `*.tsx` pattern
 *   needs its own exact key, and a missing one fails the template's bundle;
 * - with it off, what a consumer resolves is unchanged: only `dist` targets, and
 *   every exact key added for the source condition resolves exactly like the
 *   pattern it shadows.
 */
import { existsSync, readdirSync, readFileSync } from "fs";
import { join } from "path";

const root = join(__dirname, "..", "..");
const SOURCE_CONDITION = "@mrmeg/source";

type ExportTarget = string | { [condition: string]: ExportTarget } | null;
type ExportsMap = Record<string, ExportTarget>;

const PACKAGES = [
  { dir: "packages/ui", name: "@mrmeg/expo-ui" },
  { dir: "packages/media", name: "@mrmeg/expo-media" },
  { dir: "packages/purchases", name: "@mrmeg/expo-purchases" },
  { dir: "packages/analytics", name: "@mrmeg/expo-analytics" },
  { dir: "packages/ops", name: "@mrmeg/ops" },
  { dir: "packages/email", name: "@mrmeg/email" },
  { dir: "packages/platform", name: "@mrmeg/expo-platform" },
];

function readExports(dir: string): ExportsMap {
  return JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8")).exports;
}

/** Node's condition matching: the first key, in object order, that is enabled. */
function pickTarget(target: ExportTarget, conditions: Set<string>): string | null {
  if (typeof target === "string" || target === null) return target;
  for (const [condition, value] of Object.entries(target)) {
    if (condition !== "default" && !conditions.has(condition)) continue;
    const picked = pickTarget(value, conditions);
    if (picked !== null) return picked;
  }
  return null;
}

/** Node's subpath matching: an exact key first, then the most specific pattern. */
function resolveSubpath(exportsMap: ExportsMap, subpath: string, conditions: string[]): string | null {
  const enabled = new Set(conditions);
  if (subpath in exportsMap && !subpath.includes("*")) {
    return pickTarget(exportsMap[subpath], enabled);
  }
  const patterns = Object.keys(exportsMap)
    .filter((key) => key.includes("*"))
    .sort((a, b) => b.indexOf("*") - a.indexOf("*") || b.length - a.length);
  for (const key of patterns) {
    const [prefix, suffix] = key.split("*");
    if (!subpath.startsWith(prefix) || !subpath.endsWith(suffix)) continue;
    const match = subpath.slice(prefix.length, subpath.length - suffix.length);
    const target = pickTarget(exportsMap[key], enabled);
    return target === null ? null : target.replace("*", match);
  }
  return null;
}

/** Every string target an entry can produce, per condition path. */
function targetsOf(target: ExportTarget, path: string[] = []): { path: string[]; target: string }[] {
  if (typeof target === "string") return [{ path, target }];
  if (target === null) return [];
  return Object.entries(target).flatMap(([condition, value]) => targetsOf(value, [...path, condition]));
}

const MODULE = /\.(ts|tsx)$/;
const PLATFORM_VARIANT = /\.(native|web|ios|android)\.(ts|tsx)$/;

describe.each(PACKAGES)("$name exports", ({ dir }) => {
  const exportsMap = readExports(dir);

  it("lists the source condition first wherever it appears", () => {
    for (const [key, target] of Object.entries(exportsMap)) {
      if (typeof target !== "object" || target === null || !(SOURCE_CONDITION in target)) continue;
      expect([key, Object.keys(target)[0]]).toEqual([key, SOURCE_CONDITION]);
    }
  });

  it("points the source condition at files that exist under src", () => {
    for (const [key, target] of Object.entries(exportsMap)) {
      if (key.includes("*") || typeof target !== "object" || target === null) continue;
      const source = target[SOURCE_CONDITION];
      if (source === undefined) continue;
      for (const { target: file } of targetsOf(source)) {
        expect([key, file.startsWith("./src/"), existsSync(join(root, dir, file))]).toEqual([key, true, true]);
      }
    }
  });

  it("gives consumers dist targets only", () => {
    for (const [key, target] of Object.entries(exportsMap)) {
      for (const { path, target: file } of targetsOf(target)) {
        if (path[0] === SOURCE_CONDITION) continue;
        expect([key, file.startsWith("./dist/")]).toEqual([key, true]);
      }
    }
  });

  it("resolves every module a pattern exposes, with and without the condition", () => {
    const consumer = ["import", "types"];
    for (const key of Object.keys(exportsMap).filter((entry) => entry.includes("*"))) {
      const [prefix] = key.split("*");
      const sourceDir = join(root, dir, "src", prefix.slice(2));
      for (const file of readdirSync(sourceDir)) {
        if (!MODULE.test(file) || PLATFORM_VARIANT.test(file) || file.endsWith(".d.ts")) continue;
        const name = file.replace(MODULE, "");
        const subpath = `${prefix}${name}`;

        // A `null` target takes the module out of the pattern: it must not
        // resolve under any condition, here or for a consumer.
        if (exportsMap[subpath] === null) {
          for (const conditions of [[SOURCE_CONDITION, "import"], [SOURCE_CONDITION, "react-native"], consumer]) {
            expect([subpath, resolveSubpath(exportsMap, subpath, conditions)]).toEqual([subpath, null]);
          }
          continue;
        }

        // Through the source condition: the module itself.
        const source = resolveSubpath(exportsMap, subpath, [SOURCE_CONDITION, "import"]);
        expect([subpath, source]).toEqual([subpath, `./src/${prefix.slice(2)}${file}`]);

        // Without it: what the pattern alone gives a consumer.
        const withoutExact = Object.fromEntries(
          Object.entries(exportsMap).filter(([entry]) => entry === key || entry !== subpath),
        );
        expect([subpath, resolveSubpath(exportsMap, subpath, consumer)]).toEqual([
          subpath,
          resolveSubpath(withoutExact, subpath, consumer),
        ]);
      }
    }
  });
});

describe("@mrmeg/expo-ui platform-split exact keys", () => {
  it("keeps native resolution for keyboardController through the condition", () => {
    const exportsMap = readExports("packages/ui");
    expect(
      resolveSubpath(exportsMap, "./components/keyboardController", [SOURCE_CONDITION, "react-native"]),
    ).toBe("./src/components/keyboardController.native.ts");
    expect(resolveSubpath(exportsMap, "./components/keyboardController", [SOURCE_CONDITION, "browser"])).toBe(
      "./src/components/keyboardController.ts",
    );
    expect(resolveSubpath(exportsMap, "./components/keyboardController", ["react-native", "import"])).toBe(
      "./dist/components/keyboardController.js",
    );
  });
});

describe("@mrmeg/expo-ui lib subpaths", () => {
  const exportsMap = readExports("packages/ui");
  const libDir = join(root, "packages/ui/src/lib");
  const files = readdirSync(libDir).filter((file) => MODULE.test(file) && !file.endsWith(".d.ts"));
  const modules = [...new Set(files.map((file) => file.replace(PLATFORM_VARIANT, "").replace(MODULE, "")))]
    .filter((name) => name !== "index")
    .sort();

  /** What the `lib` barrel re-exports: the modules the package offers. */
  const inBarrel = [...readFileSync(join(libDir, "index.ts"), "utf8").matchAll(/^export \* from "\.\/(\w+)";$/gm)].map(
    (match) => match[1],
  );
  /**
   * Offered by subpath only: left out of the barrel so that importing `lib`
   * does not load them, and imported by path from outside the package.
   */
  const SUBPATH_ONLY = ["mediaZoom", "webFullscreen"];
  const offered = [...inBarrel, ...SUBPATH_ONLY].sort();
  const blocked = modules.filter((name) => !offered.includes(name));
  const isBlocked = (name: string) => exportsMap[`./lib/${name}`] === null;

  const CONDITION_SETS = [
    [SOURCE_CONDITION, "react-native"],
    [SOURCE_CONDITION, "browser"],
    ["react-native", "import"],
    ["browser", "import"],
    ["require"],
    ["types"],
  ];

  it("offers the barrel's modules and the two subpath-only ones, and nothing else", () => {
    expect(inBarrel.length).toBeGreaterThan(5);
    for (const name of offered) expect(modules).toContain(name);
    // `./lib/*` would hand out every file in the folder. Each module that is
    // not offered is taken back out with a `null` target, so a new file in
    // `src/lib` fails here until it is put in the barrel, in `SUBPATH_ONLY`,
    // or blocked.
    expect(modules.filter(isBlocked)).toEqual(blocked);
    expect(blocked).toEqual(expect.arrayContaining(["scopeContexts", "useAnimatedValue", "loadNativeFonts"]));
  });

  it.each(blocked)("does not resolve the private module %s under any condition", (name) => {
    for (const conditions of CONDITION_SETS) {
      expect([conditions, resolveSubpath(exportsMap, `./lib/${name}`, conditions)]).toEqual([conditions, null]);
    }
  });

  it("blocks nothing that is not a module", () => {
    const blockedKeys = Object.keys(exportsMap).filter((key) => exportsMap[key] === null);
    expect(blockedKeys.sort()).toEqual(blocked.map((name) => `./lib/${name}`));
  });

  it.each(offered)("resolves %s from src here and from dist for a consumer", (name) => {
    const subpath = `./lib/${name}`;
    const webFile = files.find((file) => file === `${name}.ts` || file === `${name}.tsx`)!;
    const nativeFile = files.find((file) => file === `${name}.native.ts` || file === `${name}.native.tsx`);

    expect(resolveSubpath(exportsMap, subpath, [SOURCE_CONDITION, "browser"])).toBe(`./src/lib/${webFile}`);
    expect(resolveSubpath(exportsMap, subpath, ["browser", "import"])).toBe(`./dist/lib/${name}.js`);
    expect(resolveSubpath(exportsMap, subpath, ["types"])).toBe(`./dist/lib/${name}.d.ts`);
    // A module with a `.native` fork: `./lib/*` alone would hand native the web file.
    expect(resolveSubpath(exportsMap, subpath, [SOURCE_CONDITION, "react-native"])).toBe(
      `./src/lib/${nativeFile ?? webFile}`,
    );
    expect(resolveSubpath(exportsMap, subpath, ["react-native", "import"])).toBe(
      nativeFile ? `./dist/lib/${name}.native.js` : `./dist/lib/${name}.js`,
    );
  });

  it("has forked modules among the offered ones", () => {
    const forked = offered.filter((name) => files.some((file) => file.startsWith(`${name}.native.`)));
    expect(forked).toEqual(["MotionView", "overlays"]);
  });
});

describe("@mrmeg/expo-media FFmpeg worker subpath", () => {
  it("serves the worker script from dist to consumers and from src here", () => {
    const exportsMap = readExports("packages/media");
    const subpath = "./processing/video-conversion/ffmpeg-worker.js";
    expect(resolveSubpath(exportsMap, subpath, ["require", "node"])).toBe(
      "./dist/processing/videoConversion/ffmpeg-worker.js",
    );
    expect(resolveSubpath(exportsMap, subpath, [SOURCE_CONDITION, "require"])).toBe(
      "./src/processing/videoConversion/ffmpeg-worker.js",
    );
  });

  it("copies the worker into dist in the package build", () => {
    const manifest = JSON.parse(readFileSync(join(root, "packages/media/package.json"), "utf8"));
    expect(manifest.scripts.build).toContain(
      "cp src/processing/videoConversion/ffmpeg-worker.js dist/processing/videoConversion/ffmpeg-worker.js",
    );
    expect(manifest.files).toContain("dist");
  });
});


describe("@mrmeg/expo-platform platform entry points", () => {
  const exportsMap = readExports("packages/platform");

  it("keeps the browser entry ahead of native in both workspace and package consumers", () => {
    expect(resolveSubpath(exportsMap, "./push", [SOURCE_CONDITION, "react-native"])).toBe("./src/push/index.native.ts");
    expect(resolveSubpath(exportsMap, "./push", [SOURCE_CONDITION, "browser", "react-native"])).toBe("./src/push/index.ts");
    expect(resolveSubpath(exportsMap, "./push", ["react-native"])).toBe("./dist/push/index.native.js");
    expect(resolveSubpath(exportsMap, "./push", ["browser", "react-native"])).toBe("./dist/push/index.js");
  });

  it("keeps the plugin out of browser resolution", () => {
    expect(resolveSubpath(exportsMap, "./plugins", [SOURCE_CONDITION, "browser"])).toBeNull();
    expect(resolveSubpath(exportsMap, "./plugins", [SOURCE_CONDITION, "node"])).toBe("./src/plugins/index.cjs");
    expect(resolveSubpath(exportsMap, "./plugins", ["node"])).toBe("./dist/plugins/index.cjs");
  });
});
