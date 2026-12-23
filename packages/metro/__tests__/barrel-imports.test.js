/**
 * @jest-environment node
 */
/* global require, __dirname, describe, it, expect, beforeAll, afterAll */
/**
 * `@mrmeg/expo-metro/barrel-imports`. A wrong rewrite reads `undefined` at runtime,
 * so every form is pinned from both sides: what it rewrites, and each use that must
 * leave the binding on the barrel. The tables are read from the installed packages,
 * so an upgrade that changes their shape fails here rather than silently shipping
 * everything again.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const babel = require("@babel/core");

const plugin = require("../barrel-imports");
const { findDefinition, isPureBarrel, readEsModuleIndex, readExpoRouterExports, readReactNativeWebExports, shouldRewriteBarrels } = plugin;

const REPO_ROOT = path.resolve(__dirname, "../../..");

function transform(code, filename = path.join(REPO_ROOT, "client/example.js"), options = {}) {
  return babel.transformSync(code, {
    babelrc: false,
    configFile: false,
    root: REPO_ROOT,
    filename,
    plugins: [[plugin, options]],
    sourceType: "unambiguous",
    compact: false,
  }).code;
}

describe("shouldRewriteBarrels", () => {
  it("accepts only a production client bundle for web", () => {
    expect(shouldRewriteBarrels({ platform: "web", isServer: false, isDev: false })).toBe(true);
    expect(shouldRewriteBarrels({ platform: "web", isDev: false })).toBe(true);
  });

  it.each([
    ["dev", { platform: "web", isServer: false, isDev: true }],
    ["a server bundle", { platform: "web", isServer: true, isDev: false }],
    ["iOS", { platform: "ios", isServer: false, isDev: false }],
    ["Android", { platform: "android", isServer: false, isDev: false }],
    ["no caller (Jest)", undefined],
    ["a caller with no dev flag", { platform: "web", isServer: false }],
  ])("refuses %s", (_name, caller) => {
    expect(shouldRewriteBarrels(caller)).toBe(false);
  });
});

const memo = "function _rn() { const data = require('react-native'); _rn = function() { return data; }; return data; }";

describe("react-native, through require", () => {
  it("rewrites the lazy form Expo's compiled packages use and removes the binding", () => {
    const out = transform(`
      function _reactnative() {
        const data = require("react-native");
        _reactnative = function() { return data; };
        return data;
      }
      export const a = _reactnative().View;
      export const b = _reactnative().Platform.OS;
    `);
    expect(out).toContain('require("react-native-web/dist/exports/View").default');
    expect(out).toContain('require("react-native-web/dist/exports/Platform").default.OS');
    expect(out).not.toContain('require("react-native")');
    expect(out).not.toContain("_reactnative");
  });

  it("rewrites the eager form, through an interop wrapper too", () => {
    const plain = transform(`
      var rn = require("react-native");
      module.exports = rn.Text;
    `);
    expect(plain).toContain('require("react-native-web/dist/exports/Text").default');
    expect(plain).not.toContain('require("react-native")');

    const wrapped = transform(`
      const rn = __toESM(require("react-native"));
      module.exports = rn.Text;
    `);
    expect(wrapped).toContain('require("react-native-web/dist/exports/Text").default');
    expect(wrapped).not.toContain('require("react-native")');
  });

  it.each([
    ["the value is passed around", "const rn = require('react-native'); use(rn);"],
    ["a computed read", "const rn = require('react-native'); use(rn[key]);"],
    ["a name web does not have", "const rn = require('react-native'); use(rn.TurboModuleRegistry);"],
    ["a write", "const rn = require('react-native'); rn.View = 1;"],
    ["one unknown read beside a known one", "const rn = require('react-native'); use(rn.View, rn.Nope);"],
    ["a reassigned binding", "let rn = require('react-native'); rn = other; use(rn.View);"],
    ["the lazy form called with arguments", `${memo} use(_rn(1).View);`],
    ["the lazy form passed around", `${memo} use(_rn);`],
    ["a function that only starts like the lazy form", "function _rn() { const data = require('react-native'); track(); return data; } use(_rn().View);"],
    ["a lazy form taking a parameter", "function _rn(x) { const data = require('react-native'); _rn = function() { return data; }; return data; } use(_rn().View);"],
    ["a binding nothing reads", "const rn = require('react-native');"],
    ["a lazy form nothing calls", memo],
  ])("leaves the barrel when %s", (_name, code) => {
    const out = transform(code);
    expect(out).toMatch(/require\(['"]react-native['"]\)/);
    expect(out).not.toContain("react-native-web/dist/exports");
  });

  it("leaves a local `require` alone", () => {
    const code = "function f(require) { const rn = require('react-native'); return rn.View; } f(load);";
    const out = transform(code);
    expect(out).toMatch(/require\(['"]react-native['"]\)/);
    expect(out).toContain("f(load)");
    const topLevel = "const require = custom; const rn = require('react-native'); use(rn.View);";
    expect(transform(topLevel)).toMatch(/require\(['"]react-native['"]\)/);
  });

  it("leaves other packages alone", () => {
    const out = transform("const other = require('some-package'); use(other.View);");
    expect(out).toContain("some-package");
    expect(out).toContain("other.View");
  });
});

describe("expo-router, through import", () => {
  it("points each named import at its module, keeping the local name", () => {
    const out = transform(`
      import { Stack as RootStack, useRouter } from "expo-router";
      use(RootStack, useRouter);
    `);
    expect(out).toMatch(/import \{ default as RootStack \} from ["']expo-router\/build\/layouts\/StackClient["']/);
    expect(out).toMatch(/import \{ useRouter \} from ["']expo-router\/build\/hooks\/useRouter["']/);
    expect(out).not.toMatch(/from ["']expo-router["']/);
  });

  it("keeps on the barrel what has no target, and a namespace import", () => {
    const unknown = transform('import { Href, useRouter } from "expo-router"; use(useRouter);');
    expect(unknown).toMatch(/import \{ Href \} from ["']expo-router["']/);
    expect(unknown).toContain("hooks/useRouter");

    const namespace = transform('import * as ExpoRouter from "expo-router"; use(ExpoRouter);');
    expect(namespace).toMatch(/import \* as ExpoRouter from ["']expo-router["']/);
  });
});

describe("barrels inside a listed package", () => {
  let dir;
  const inPackage = (...parts) => path.join(dir, "node_modules/demo/build", ...parts);
  const write = (relative, source) => {
    const file = inPackage(relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, source);
  };
  const header = '"use strict";\nObject.defineProperty(exports, "__esModule", {\n    value: true\n});\n';

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "barrel-imports-"));
    write("real.js", `${header}Object.defineProperty(exports, "real", {\n    enumerable: true,\n    get: function() {\n        return real;\n    }\n});\nconst real = 1;\n`);
    write(
      "barrel.js",
      `${header}0 && (module.exports = {\n    real: null\n});\n_export(exports, {\n    get real () {\n        return _real.real;\n    }\n});\nconst _real = require("./real");\nfunction _export(target, all) {\n    for(var name in all)Object.defineProperty(target, name, {\n        get: Object.getOwnPropertyDescriptor(all, name).get\n    });\n}\n`,
    );
    write(
      "impure.js",
      `${header}_export(exports, {\n    get real () {\n        return _real.real;\n    }\n});\nconst _real = require("./real");\nregister();\nfunction _export(target, all) {}\n`,
    );
    write(
      "sideeffect.js",
      `${header}_export(exports, {\n    get real () {\n        return _real.real;\n    }\n});\nconst _real = require("./real");\nrequire("./setup");\nfunction _export(target, all) {}\n`,
    );
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("tells a pure barrel from a module that does something at load", () => {
    expect(isPureBarrel(inPackage("barrel.js"))).toBe(true);
    expect(isPureBarrel(inPackage("impure.js"))).toBe(false);
    expect(isPureBarrel(inPackage("sideeffect.js"))).toBe(false);
    expect(isPureBarrel(inPackage("real.js"))).toBe(false);
  });

  it("follows a barrel to the defining module", () => {
    expect(findDefinition(inPackage("barrel.js"), "real")).toEqual({ file: inPackage("real.js"), exportName: "real" });
    expect(findDefinition(inPackage("barrel.js"), "missing")).toBeNull();
  });

  const consumer = (request) => `const b = require("${request}"); use(b.real);`;

  it("rewrites a relative require of a pure barrel in a listed package", () => {
    const out = transform(consumer("./barrel"), inPackage("consumer.js"), { packages: ["demo"] });
    expect(out).toContain('require("./real").real');
    expect(out).not.toContain('require("./barrel")');
  });

  it("keeps a module with a side effect", () => {
    const out = transform(consumer("./impure"), inPackage("consumer.js"), { packages: ["demo"] });
    expect(out).toContain('require("./impure")');
  });

  it("keeps the barrel outside a listed package", () => {
    const out = transform(consumer("./barrel"), inPackage("consumer.js"), { packages: ["another"] });
    expect(out).toContain('require("./barrel")');
  });
});

describe("the installed packages", () => {
  it("react-native-web's index still reads as a table", () => {
    const table = readReactNativeWebExports(REPO_ROOT);
    expect(table.get("View")).toEqual({ request: "react-native-web/dist/exports/View", exportName: "default" });
    for (const { request } of table.values()) {
      const file = path.join(REPO_ROOT, "node_modules", request);
      expect(fs.existsSync(path.join(file, "index.js"))).toBe(true);
    }
  });

  it("every expo-router export it maps resolves to a file under build/ with that export", () => {
    const table = readExpoRouterExports(REPO_ROOT);
    expect(table.size).toBeGreaterThan(50);
    for (const name of ["Stack", "Link", "Redirect", "router", "useRouter", "usePathname", "useLocalSearchParams"]) {
      expect(table.has(name)).toBe(true);
    }
    for (const { request, exportName } of table.values()) {
      expect(request).toMatch(/^expo-router\/build\//);
      expect(exportName).toBeTruthy();
      const base = path.join(REPO_ROOT, "node_modules", request);
      const found = [`${base}.js`, `${base}.web.js`, path.join(base, "index.js")].some((file) => fs.existsSync(file));
      expect(found).toBe(true);
    }
  });

  it("react-native-screens' flags are named in its index", () => {
    const table = readEsModuleIndex("react-native-screens", "lib/module/index.js", REPO_ROOT);
    expect(table.get("featureFlags")).toEqual({
      request: "react-native-screens/lib/module/flags",
      exportName: "featureFlags",
    });
  });

  it("finds the barrels expo-router's own modules read", () => {
    const build = path.join(REPO_ROOT, "node_modules/expo-router/build");
    expect(isPureBarrel(path.join(build, "react-navigation/bottom-tabs/index.js"))).toBe(true);
    expect(isPureBarrel(path.join(build, "react-navigation/elements/index.js"))).toBe(true);
    expect(isPureBarrel(path.join(build, "ExpoRoot.js"))).toBe(false);
  });
});
