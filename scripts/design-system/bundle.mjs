/**
 * The component bundle of the Claude design system: `components/bundle.js`.
 *
 * One IIFE that reads `window.React` and `window.ReactDOM` and assigns
 * `window.ExpoUI`, built with esbuild from `packages/ui/src` for web
 * (`react-native` aliased to `react-native-web`, `.web.*` files first). Its
 * first line is the `@ds-bundle` header the Design System page reads to learn
 * the namespace and the components it may mount.
 *
 * `loadBundle` evaluates a built bundle in a Node `vm` context, which is how
 * the build counts its exports and reads the colors the bundle really carries
 * without a browser.
 */
import { build } from "esbuild";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import vm from "node:vm";

/** The global the bundle assigns, and the `namespace` of its header. */
export const NAMESPACE = "ExpoUI";

/** The Design System type refuses a larger `components/bundle.js`. */
export const MAX_BUNDLE_BYTES = 6 * 1024 * 1024;

/**
 * Text a classic `<script>` cannot hold: the page inlines the bundle, and either
 * one would end the script early or open an HTML comment inside it.
 */
export const UNSAFE_SEQUENCES = ["</script", "<!--"];

/**
 * Modules the bundle takes from the page instead of bundling. The page loads
 * its own React before the bundle; `expo-haptics` has no web implementation
 * worth shipping, so haptics do nothing in a card.
 */
const PAGE_GLOBALS = {
  react: "module.exports = window.React;",
  "react-dom": "module.exports = window.ReactDOM;",
  "react-dom/client": "module.exports = window.ReactDOM;",
  "react/jsx-runtime": "const R = window.React; const jsx = (type, props, key) => R.createElement(type, key === undefined ? props : { ...props, key }); module.exports = { jsx, jsxs: jsx, Fragment: R.Fragment };",
  "expo-haptics": "const noop = async () => {}; module.exports = { impactAsync: noop, notificationAsync: noop, selectionAsync: noop, ImpactFeedbackStyle: { Light: \"light\", Medium: \"medium\", Heavy: \"heavy\", Soft: \"soft\", Rigid: \"rigid\" }, NotificationFeedbackType: { Success: \"success\", Warning: \"warning\", Error: \"error\" } };",
};

/** `.ts`, else `.tsx`: `Glass` is the one aliased module that is a component. */
function sourceFile(base) {
  return [".ts", ".tsx"].map((extension) => base + extension).find((file) => existsSync(file)) ?? `${base}.ts`;
}

function resolution(root) {
  return {
    name: "design-system-resolution",
    setup(esbuild) {
      esbuild.onResolve(
        { filter: /^(react|react-dom|react-dom\/client|react\/jsx-runtime|react\/jsx-dev-runtime|expo-haptics)$/ },
        (args) => ({
          path: args.path === "react/jsx-dev-runtime" ? "react/jsx-runtime" : args.path,
          namespace: "design-system-global",
        })
      );
      esbuild.onLoad({ filter: /.*/, namespace: "design-system-global" }, (args) => ({
        contents: PAGE_GLOBALS[args.path],
        loader: "js",
      }));
      // The entry's own imports of the kit and the app. A path a plugin returns
      // skips esbuild's package lookup, so these three modules are compiled the
      // way the bundle has always compiled them; resolved as relative paths
      // they would pick up `"type": "module"` from the kit's package.json and
      // interop with React differently. Everything they import in turn goes
      // through esbuild's resolver as usual.
      esbuild.onResolve({ filter: /^@ui\// }, (args) => ({
        path: sourceFile(join(root, "packages", "ui", "src", args.path.slice("@ui/".length))),
      }));
      esbuild.onResolve({ filter: /^@client\// }, (args) => ({
        path: sourceFile(join(root, "client", args.path.slice("@client/".length))),
      }));
    },
  };
}

/** Line 1 of the bundle. The page parses it, so its shape is the type's, not ours. */
export function bundleHeader(components) {
  const header = { format: 4, namespace: NAMESPACE, components: components.map((name) => ({ name })) };
  return `/* @ds-bundle: ${JSON.stringify(header)} */`;
}

/** Build the bundle for the repo at `root` and return its text. Writes nothing. */
export async function buildBundle({ root, components }) {
  const entry = join(root, "scripts", "design-system", "entry.js");
  const header = bundleHeader(components);
  const result = await build({
    // The entry goes in on stdin, not as a file. As a file inside this repo it
    // falls under the root tsconfig.json, whose `strict` makes esbuild open the
    // output with "use strict", and that puts every bundled dependency in
    // strict mode. On stdin no tsconfig applies to it.
    stdin: {
      contents: await readFile(entry, "utf8"),
      resolveDir: dirname(entry),
      sourcefile: "entry.js",
      loader: "js",
    },
    absWorkingDir: root,
    bundle: true,
    format: "iife",
    globalName: NAMESPACE,
    minify: true,
    platform: "browser",
    target: "es2020",
    jsx: "automatic",
    alias: { "react-native": "react-native-web" },
    resolveExtensions: [".web.tsx", ".web.ts", ".web.jsx", ".web.js", ".tsx", ".ts", ".jsx", ".js", ".mjs", ".json"],
    mainFields: ["browser", "module", "main"],
    // `@mrmeg/source` points the workspace packages' `exports` at `src`, so the
    // bundle never depends on a `dist` being built.
    conditions: ["@mrmeg/source", "browser"],
    define: {
      "process.env.NODE_ENV": "\"production\"",
      "process.env.EXPO_OS": "\"web\"",
      __DEV__: "false",
      global: "window",
    },
    // React Native packages ship JSX in `.js` files.
    loader: { ".js": "jsx", ".mjs": "jsx", ".png": "dataurl", ".ttf": "dataurl", ".woff2": "dataurl" },
    banner: { js: header },
    legalComments: "none",
    plugins: [resolution(root)],
    write: false,
    logLevel: "warning",
  });
  const text = result.outputFiles[0].text;
  if (text.slice(header.length).trimStart().startsWith("\"use strict\"")) {
    throw new Error("the bundle opens with \"use strict\", which would run its sloppy-mode dependencies in strict mode");
  }
  return text;
}

/**
 * Evaluate a bundle the way a card does, minus the DOM, and return what it
 * assigned to `window.ExpoUI`. React comes from this repo's own `react` and
 * `react-dom`; nothing renders, so their version does not matter here.
 */
export function loadBundle(text, root) {
  const require = createRequire(join(root, "package.json"));
  const window = {};
  Object.assign(window, {
    window,
    self: window,
    global: window,
    navigator: { userAgent: "node", product: "", platform: "" },
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    }),
    requestAnimationFrame: (callback) => setTimeout(callback, 0),
    cancelAnimationFrame: clearTimeout,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Promise,
    React: require("react"),
    ReactDOM: require("react-dom"),
  });
  vm.runInContext(text, vm.createContext(window), { filename: "bundle.js" });
  const namespace = window[NAMESPACE];
  if (!namespace || typeof namespace !== "object") {
    throw new Error(`the bundle did not assign window.${NAMESPACE}`);
  }
  return namespace;
}
