/**
 * Text scan of `packages/ui/src` and `packages/ui/dist` for modules the UI
 * package must not reach for. A plain substring match, so a comment naming one
 * counts too.
 *
 * `react-native-reanimated` is allowed only in platform files whose name
 * contains `.native.` (`MotionView.native.tsx`, `useCollapse.native.ts`, and
 * their built `.js` / `.d.ts`): native consumers already carry it, but on web
 * it is about 750 kB raw (`docs/bundle-analysis.md`) and the web files run on
 * plain CSS instead. The Jest setup (`src/jest-setup.cjs`, copied to
 * `dist/jest-setup.cjs`) may name it too: it stubs the module for an app's
 * tests, and no bundle imports it. `react-native-worklets` stays banned everywhere: Reanimated
 * 4 brings it, and `runOnJS` comes from Reanimated.
 *
 * Usage:
 *   node scripts/check-ui-forbidden-imports.mjs [--package-root <dir>]
 *
 * `--package-root` scans `<dir>/src` and `<dir>/dist` instead of the UI
 * package's (the test points it at a fixture).
 */
import { readdir, readFile, stat } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const args = process.argv.slice(2);
let packageRoot = join(root, "packages/ui");
for (let index = 0; index < args.length; index += 1) {
  if (args[index] === "--package-root" && args[index + 1]) {
    packageRoot = resolve(args[index + 1]);
    index += 1;
  } else {
    console.error(`check-ui-forbidden-imports: unexpected argument "${args[index]}"`);
    console.error("Usage: node scripts/check-ui-forbidden-imports.mjs [--package-root <dir>]");
    process.exit(1);
  }
}

const scanRoots = [
  join(packageRoot, "src"),
  join(packageRoot, "dist"),
];

const isNativeFile = (file) => basename(file).includes(".native.");
const JEST_SETUP_FILES = new Set(["src/jest-setup.cjs", "dist/jest-setup.cjs"]);
const isJestSetup = (file) => JEST_SETUP_FILES.has(relative(packageRoot, file).split("\\").join("/"));

/** Each token, and the files it is allowed in (none when `allowedIn` is absent). */
const forbidden = [
  {
    token: "react-native-reanimated",
    allowedIn: (file) => isNativeFile(file) || isJestSetup(file),
    rule: "allowed only in `.native.` files and the Jest setup",
  },
  { token: "react-native-worklets" },
  // Icons are package-owned glyph data; nothing in the package may reach for a
  // vector-icon or Lucide runtime.
  { token: "lucide-react-native" },
  { token: "lucide-react" },
  { token: "@expo/vector-icons" },
];
const extensions = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"]);

async function pathExists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? listFiles(path) : path;
    })
  );

  return files.flat().filter((path) => extensions.has(path.slice(path.lastIndexOf("."))));
}

const hits = [];
const scannedRoots = [];

for (const scanRoot of scanRoots) {
  if (!(await pathExists(scanRoot))) continue;

  scannedRoots.push(relative(root, scanRoot));

  for (const file of await listFiles(scanRoot)) {
    const source = await readFile(file, "utf8");
    for (const { token, allowedIn, rule } of forbidden) {
      if (source.includes(token) && !allowedIn?.(file)) {
        hits.push(`${relative(root, file)} contains ${token}${rule ? ` (${rule})` : ""}`);
      }
    }
  }
}

if (hits.length > 0) {
  console.error("Forbidden UI package imports found:");
  for (const hit of hits) {
    console.error(`- ${hit}`);
  }
  process.exit(1);
}

console.log(`UI forbidden import scan passed: ${scannedRoots.join(", ")}`);
