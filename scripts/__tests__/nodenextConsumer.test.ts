/**
 * NodeNext consumer fixture for the published packages.
 *
 * A consumer on `module`/`moduleResolution: nodenext` resolves the built
 * declarations the way Node resolves JavaScript: `./foo` is not `./foo.d.ts`
 * and `./dir` is not `./dir/index.d.ts`. Every such import in a `.d.ts` fails
 * to resolve, `skipLibCheck` (on in nearly every app) hides the error, and each
 * symbol behind it silently becomes `any` — `createMediaHandlers` typed as `any`
 * compiles, and so does every wrong call to it.
 *
 * This builds `@mrmeg/expo-ui`, `@mrmeg/expo-media`, `@mrmeg/expo-purchases`,
 * `@mrmeg/expo-analytics`, `@mrmeg/ops` and `@mrmeg/email` the way their `build` scripts do (`tsc -p
 * tsconfig.build.json`, then
 * `scripts/fix-package-esm.mjs`), installs each under a throwaway project's
 * `node_modules` with its real `package.json`, and type-checks an ESM entry that
 * imports every public entry point — each `exports` key, with the `*` patterns
 * expanded to the modules they expose. It fails on:
 *
 * - an entry point the fixture cannot import,
 * - any module specifier in a built declaration that does not resolve,
 * - any export of an entry point whose type is `any`.
 *
 * The fixture sets no `customConditions`, so it is also the proof that the
 * repo-only `@mrmeg/source` export condition is inert for consumers: its `src`
 * targets are not installed here, and nothing may resolve through them.
 *
 * The same build is then resolved the way a phone app bundles it, with Metro's own
 * resolver: an import of a module that has a platform file beside it
 * (`compress.native.js`) has to reach that file. The template's own bundles cannot
 * show a mistake here, because they resolve the packages to `src`.
 */
import { execFileSync } from "child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "fs";
import { resolve as metroResolve } from "metro-resolver";
import { tmpdir } from "os";
import { dirname, join, relative, sep } from "path";
import ts from "typescript";

const root = join(__dirname, "..", "..");
const tscBin = join(root, "node_modules", "typescript", "bin", "tsc");

const PACKAGES = [
  { key: "ui", dir: "packages/ui" },
  { key: "media", dir: "packages/media" },
  { key: "purchases", dir: "packages/purchases" },
  { key: "analytics", dir: "packages/analytics" },
  { key: "ops", dir: "packages/ops" },
  { key: "email", dir: "packages/email" },
] as const;

/** The repo-only condition that points at `src`; a consumer never sets it. */
const SOURCE_CONDITION = "@mrmeg/source";

type ExportTarget = string | { [condition: string]: ExportTarget } | null;

interface Manifest {
  name: string;
  exports: Record<string, ExportTarget>;
}

interface EntryPoint {
  specifier: string;
  packageName: string;
}

jest.setTimeout(15 * 60 * 1000);

let workspace: string;
let fixtureRoot: string;
let program: ts.Program;
let entryPoints: EntryPoint[];
const compilerOptions: ts.CompilerOptions = {
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  target: ts.ScriptTarget.ES2022,
  lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
  jsx: ts.JsxEmit.ReactJSX,
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  types: [],
};

/** The declaration target a consumer's TypeScript picks for one export entry. */
function typesTarget(target: ExportTarget): string | null {
  if (typeof target === "string") return target.endsWith(".d.ts") ? target : null;
  if (!target) return null;
  for (const [condition, value] of Object.entries(target)) {
    if (condition === SOURCE_CONDITION) continue;
    if (condition === "types") return typeof value === "string" ? value : typesTarget(value);
  }
  return null;
}

/** Every importable specifier of one installed package: exact keys plus expanded patterns. */
function entryPointsOf(manifest: Manifest, installedDir: string): string[] {
  const specifiers = new Set<string>();
  for (const [key, target] of Object.entries(manifest.exports)) {
    const types = typesTarget(target);
    if (!types) continue; // assets such as `./design-system.json`
    if (!key.includes("*")) {
      specifiers.add(key === "." ? manifest.name : `${manifest.name}/${key.slice(2)}`);
      continue;
    }
    const [before, after] = types.split("*");
    const directory = join(installedDir, before);
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(after)) continue;
      const name = file.slice(0, -after.length);
      // Platform variants are reached through their base module, never directly.
      if (/\.(native|web|ios|android)$/.test(name)) continue;
      // A `null` target blocks one module the pattern would otherwise expose: it is
      // not an entry point, and importing it is meant to fail.
      if (manifest.exports[key.replace("*", name)] === null) continue;
      specifiers.add(`${manifest.name}/${key.slice(2).replace("*", name)}`);
    }
  }
  return [...specifiers].sort();
}

function isPackageDeclaration(fileName: string): boolean {
  return fileName.startsWith(join(fixtureRoot, "node_modules", "@mrmeg") + sep) && fileName.endsWith(".d.ts");
}

function moduleSpecifiersOf(sourceFile: ts.SourceFile): ts.StringLiteralLike[] {
  const found: ts.StringLiteralLike[] = [];
  const visit = (node: ts.Node) => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      found.push(node.moduleSpecifier);
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      found.push(node.argument.literal);
    } else if (ts.isModuleDeclaration(node) && ts.isStringLiteralLike(node.name)) {
      // `declare module "x"` augmentations name a module; they do not import one.
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

/**
 * Dependencies whose own ESM declarations do not resolve under `nodenext`.
 * `@rn-primitives/*` ships `index.d.mts` with `export * from './dialog'`, so its
 * members are `any` to a NodeNext consumer of *any* package that re-exports them.
 * That is theirs to fix; an export typed `typeof DialogPrimitive.Trigger` in our
 * declarations is correct and inherits the `any`.
 */
const UNTYPED_UNDER_NODENEXT = [/^@rn-primitives\//];

/**
 * Node built-ins named by declarations of server-only entry points. They resolve
 * through `@types/node` (or Bun's types), which every Node or Bun server project
 * has and this fixture deliberately leaves out (`types: []`), so here they are
 * unresolved and what crosses them is `any`. Pinned, so a new one is noticed;
 * the "with Node's types" test below proves they resolve and type once present.
 */
const NODE_BUILTIN_IMPORTS = ['node_modules/@mrmeg/expo-analytics/dist/server/http.d.ts: "node:http"'];
const ANY_WITHOUT_NODE_TYPES = ["@mrmeg/expo-analytics/server: NodeRequestLike"];

const EXPECTED_INHERITED_ANY = [
  "AlertDialogAction (@rn-primitives/alert-dialog)",
  "AlertDialogCancel (@rn-primitives/alert-dialog)",
  "AlertDialogTrigger (@rn-primitives/alert-dialog)",
  "DialogClose (@rn-primitives/dialog)",
  "DialogTrigger (@rn-primitives/dialog)",
  "DropdownMenu (@rn-primitives/dropdown-menu)",
  "DropdownMenuGroup (@rn-primitives/dropdown-menu)",
  "DropdownMenuPortal (@rn-primitives/dropdown-menu)",
  "DropdownMenuRadioGroup (@rn-primitives/dropdown-menu)",
  "DropdownMenuSub (@rn-primitives/dropdown-menu)",
  "Popover (@rn-primitives/popover)",
];

/**
 * The external module an `any` export takes its type from: the bare-specifier
 * import at the root of a `typeof Imported.Member` / `Imported.Member` in its
 * declared type, followed through the local aliases and variables in between
 * (`Popover: PopoverComponent`, `type PopoverComponent = typeof PopoverRoot & …`,
 * `PopoverRoot: typeof PopoverPrimitive.Root`).
 */
function inheritedFrom(checker: ts.TypeChecker, symbol: ts.Symbol): string | null {
  const seen = new Set<ts.Node>();

  const fromEntity = (name: ts.EntityName, depth: number): string | null => {
    let entity = name;
    while (ts.isQualifiedName(entity)) entity = entity.left;
    const declaration = checker.getSymbolAtLocation(entity)?.declarations?.[0];
    if (!declaration) return null;
    let node: ts.Node | undefined = declaration;
    while (node && !ts.isImportDeclaration(node) && !ts.isSourceFile(node)) node = node.parent;
    if (node && ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      if (specifier.startsWith("@mrmeg/")) return null;
      if (!specifier.startsWith(".")) return specifier;
      // A kit module re-declaring something (`overlayPrimitives/*`): look at that declaration.
      const qualified = checker.getSymbolAtLocation(name);
      if (!qualified || !ts.isQualifiedName(name)) return null;
      const target = qualified.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(qualified) : qualified;
      return target.declarations?.[0] ? fromDeclaration(target.declarations[0], depth + 1) : null;
    }
    return fromDeclaration(declaration, depth + 1);
  };

  const fromType = (type: ts.TypeNode, depth: number): string | null => {
    let found: string | null = null;
    const visit = (node: ts.Node) => {
      if (found) return;
      if (ts.isTypeQueryNode(node)) found = fromEntity(node.exprName, depth);
      else if (ts.isTypeReferenceNode(node)) found = fromEntity(node.typeName, depth);
      if (!found) ts.forEachChild(node, visit);
    };
    visit(type);
    return found;
  };

  const fromDeclaration = (declaration: ts.Declaration, depth: number): string | null => {
    if (depth > 6 || seen.has(declaration)) return null;
    seen.add(declaration);
    if (ts.isVariableDeclaration(declaration) && declaration.type) return fromType(declaration.type, depth);
    if (ts.isTypeAliasDeclaration(declaration)) return fromType(declaration.type, depth);
    return null;
  };

  const declaration = symbol.declarations?.[0];
  return declaration ? fromDeclaration(declaration, 0) : null;
}

beforeAll(() => {
  // The installed packages import react-native, @tanstack/react-query, zustand,
  // … from their declarations. A `node_modules` link one level above the fixture
  // lets those resolve against the workspace install, the way they would against
  // a consumer's, while the fixture's own `node_modules/@mrmeg/*` shadows the
  // workspace packages.
  // Real path: TypeScript reports source files by it, and macOS's tmpdir is a link.
  workspace = realpathSync(mkdtempSync(join(tmpdir(), "nodenext-consumer-")));
  symlinkSync(join(root, "node_modules"), join(workspace, "node_modules"), "dir");
  fixtureRoot = join(workspace, "fixture");

  entryPoints = [];
  for (const pkg of PACKAGES) {
    const manifest = JSON.parse(readFileSync(join(root, pkg.dir, "package.json"), "utf8")) as Manifest;
    const installedDir = join(fixtureRoot, "node_modules", ...manifest.name.split("/"));
    mkdirSync(installedDir, { recursive: true });
    writeFileSync(join(installedDir, "package.json"), JSON.stringify(manifest, null, 2));

    const dist = join(installedDir, "dist");
    execFileSync("node", [tscBin, "-p", join(pkg.dir, "tsconfig.build.json"), "--outDir", dist], {
      cwd: root,
      stdio: "pipe",
    });
    execFileSync("node", ["scripts/fix-package-esm.mjs", pkg.key, "--dist", dist], {
      cwd: root,
      stdio: "pipe",
    });

    for (const specifier of entryPointsOf(manifest, installedDir)) {
      entryPoints.push({ specifier, packageName: manifest.name });
    }
  }

  writeFileSync(
    join(fixtureRoot, "package.json"),
    JSON.stringify({ name: "nodenext-consumer", private: true, type: "module" }, null, 2),
  );
  const entry = entryPoints
    .map(({ specifier }, index) => `import * as entry${index} from ${JSON.stringify(specifier)};`)
    .concat([
      "",
      `export const entries = [${entryPoints.map((_, index) => `entry${index}`).join(", ")}];`,
      "",
    ])
    .join("\n");
  writeFileSync(join(fixtureRoot, "index.ts"), entry);

  program = ts.createProgram({ rootNames: [join(fixtureRoot, "index.ts")], options: compilerOptions });
});

afterAll(() => {
  if (workspace && existsSync(workspace)) rmSync(workspace, { recursive: true, force: true });
});

function format(diagnostics: readonly ts.Diagnostic[]): string {
  return ts.formatDiagnostics(diagnostics, {
    getCanonicalFileName: (fileName) => fileName,
    getCurrentDirectory: () => fixtureRoot,
    getNewLine: () => "\n",
  });
}

describe("NodeNext consumer of the built packages", () => {
  it("covers every package's public entry points", () => {
    const byPackage = new Map<string, number>();
    for (const { packageName } of entryPoints) {
      byPackage.set(packageName, (byPackage.get(packageName) ?? 0) + 1);
    }
    expect([...byPackage.keys()].sort()).toEqual([
      "@mrmeg/email",
      "@mrmeg/expo-analytics",
      "@mrmeg/expo-media",
      "@mrmeg/expo-purchases",
      "@mrmeg/expo-ui",
      "@mrmeg/ops",
    ]);
    // The `components/*` pattern expands to the individual modules consumers
    // deep-import, not just the barrel.
    const specifiers = entryPoints.map(({ specifier }) => specifier);
    expect(specifiers).toEqual(
      expect.arrayContaining([
        "@mrmeg/expo-ui/components/Button",
        "@mrmeg/expo-ui/components/Icon",
        "@mrmeg/expo-media/processing/image-compression/config",
        "@mrmeg/expo-media/server",
        "@mrmeg/expo-purchases/server",
        "@mrmeg/expo-analytics/native",
        "@mrmeg/expo-analytics/server",
        "@mrmeg/ops/server",
        "@mrmeg/ops/react-query",
      ]),
    );
  });

  it("imports every entry point without an error", () => {
    const entryFile = program.getSourceFile(join(fixtureRoot, "index.ts"));
    expect(entryFile).toBeDefined();
    const diagnostics = [
      ...program.getSyntacticDiagnostics(entryFile),
      ...program.getSemanticDiagnostics(entryFile),
    ];
    expect(format(diagnostics)).toBe("");
  });

  it("resolves every module specifier in the built declarations", () => {
    const unresolved: string[] = [];
    const nodeBuiltins: string[] = [];
    let checked = 0;
    for (const sourceFile of program.getSourceFiles()) {
      if (!isPackageDeclaration(sourceFile.fileName)) continue;
      for (const specifier of moduleSpecifiersOf(sourceFile)) {
        checked += 1;
        const { resolvedModule } = ts.resolveModuleName(
          specifier.text,
          sourceFile.fileName,
          compilerOptions,
          ts.sys,
          undefined,
          undefined,
          program.getModeForUsageLocation(sourceFile, specifier),
        );
        if (!resolvedModule) {
          const label = `${relative(fixtureRoot, sourceFile.fileName)}: ${JSON.stringify(specifier.text)}`;
          (specifier.text.startsWith("node:") ? nodeBuiltins : unresolved).push(label);
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(unresolved).toEqual([]);
    expect(nodeBuiltins.sort()).toEqual(NODE_BUILTIN_IMPORTS);
  });

  it("types no export of any entry point as `any`", () => {
    const checker = program.getTypeChecker();
    const entryFile = program.getSourceFile(join(fixtureRoot, "index.ts"))!;
    const anyExports: string[] = [];
    const inherited = new Set<string>();
    let checked = 0;

    for (const statement of entryFile.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      const moduleSymbol = checker.getSymbolAtLocation(statement.moduleSpecifier);
      if (!moduleSymbol) {
        anyExports.push(`${statement.moduleSpecifier.text}: module did not resolve`);
        continue;
      }
      for (const exported of checker.getExportsOfModule(moduleSymbol)) {
        const target =
          exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
        const type =
          target.flags & ts.SymbolFlags.Value
            ? checker.getTypeOfSymbolAtLocation(target, statement)
            : checker.getDeclaredTypeOfSymbol(target);
        checked += 1;
        if (!(type.flags & ts.TypeFlags.Any)) continue;
        const origin = inheritedFrom(checker, target);
        if (origin && UNTYPED_UNDER_NODENEXT.some((pattern) => pattern.test(origin))) {
          inherited.add(`${exported.getName()} (${origin})`);
          continue;
        }
        anyExports.push(`${statement.moduleSpecifier.text}: ${exported.getName()}`);
      }
    }

    expect(checked).toBeGreaterThan(200);
    expect(anyExports.filter((name) => !ANY_WITHOUT_NODE_TYPES.includes(name))).toEqual([]);
    expect(anyExports.filter((name) => ANY_WITHOUT_NODE_TYPES.includes(name)).sort()).toEqual(ANY_WITHOUT_NODE_TYPES);
    // Pinned so a dependency that starts (or stops) degrading is noticed.
    expect([...inherited].sort()).toEqual(EXPECTED_INHERITED_ANY);
  });

  it("with Node's types, the server-only declarations resolve their built-ins and type every export", () => {
    const withNode = ts.createProgram({
      rootNames: [join(fixtureRoot, "index.ts")],
      options: { ...compilerOptions, types: ["node"] },
    });
    const checker = withNode.getTypeChecker();
    // Ambient module symbols are named with their quotes: `"node:http"`.
    const ambient = new Set(checker.getAmbientModules().map((symbol) => symbol.getName().replace(/^"|"$/g, "")));
    for (const label of NODE_BUILTIN_IMPORTS) {
      const specifier = JSON.parse(label.slice(label.indexOf(": ") + 2)) as string;
      expect([specifier, ambient.has(specifier)]).toEqual([specifier, true]);
    }
    const entryFile = withNode.getSourceFile(join(fixtureRoot, "index.ts"))!;
    const stillAny: string[] = [];
    for (const statement of entryFile.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      const moduleSymbol = checker.getSymbolAtLocation(statement.moduleSpecifier);
      if (!moduleSymbol) continue;
      for (const exported of checker.getExportsOfModule(moduleSymbol)) {
        const label = `${statement.moduleSpecifier.text}: ${exported.getName()}`;
        if (!ANY_WITHOUT_NODE_TYPES.includes(label)) continue;
        const target = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
        if (checker.getDeclaredTypeOfSymbol(target).flags & ts.TypeFlags.Any) stillAny.push(label);
      }
    }
    expect(stillAny).toEqual([]);
  });
});

type Platform = "ios" | "android" | "web";

/** The file Metro bundles for a relative import, with the lookups Expo configures per platform. */
function metroFileFor(originModulePath: string, specifier: string, platform: Platform): string {
  const isFile = (path: string) => existsSync(path) && statSync(path).isFile();
  const context = {
    allowHaste: false,
    assetExts: new Set<string>(),
    sourceExts: ["ts", "tsx", "mjs", "js", "jsx", "json", "cjs"],
    preferNativePlatform: platform !== "web",
    originModulePath,
    mainFields: ["react-native", "browser", "main"],
    extraNodeModules: null,
    nodeModulesPaths: [],
    disableHierarchicalLookup: false,
    unstable_enablePackageExports: true,
    unstable_conditionNames: [],
    unstable_conditionsByPlatform: {},
    unstable_logWarning: () => {},
    customResolverOptions: {},
    dev: false,
    doesFileExist: isFile,
    fileSystemLookup: (path: string) =>
      existsSync(path)
        ? { exists: true, type: isFile(path) ? "f" : "d", realPath: realpathSync(path) }
        : { exists: false },
    getPackage: () => null,
    getPackageForModule: () => null,
    resolveAsset: () => null,
    resolveHasteModule: () => null,
    resolveHastePackage: () => null,
    redirectModulePath: (path: string) => path,
    resolveRequest: metroResolve,
  } as unknown as Parameters<typeof metroResolve>[0];
  const resolution = metroResolve(context, specifier, platform);
  if (resolution.type !== "sourceFile") throw new Error(`${specifier}: resolved to ${resolution.type}`);
  return resolution.filePath;
}

/** Suffixes Metro tries for a platform, in its order. */
const PLATFORM_SUFFIXES: Record<Platform, string[]> = {
  ios: [".ios", ".native", ""],
  android: [".android", ".native", ""],
  web: [".web", ""],
};

function builtModules(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return builtModules(path);
    return entry.name.endsWith(".js") ? [path] : [];
  });
}

/** Every relative `from "…"`, `import "…"`, `import("…")` and `require("…")` in a built module. */
function relativeSpecifiersOf(file: string): string[] {
  return ts
    .preProcessFile(readFileSync(file, "utf8"), true, true)
    .importedFiles.map(({ fileName }) => fileName)
    .filter((specifier) => /^\.\.?(\/|$)/.test(specifier));
}

describe("Metro consumer of the built packages", () => {
  it.each(["ios", "android", "web"] as const)("bundles the %s file of every platform-split module", (platform) => {
    const wrong: string[] = [];
    const splitModules = new Set<string>();

    for (const pkg of PACKAGES) {
      const { name } = JSON.parse(readFileSync(join(root, pkg.dir, "package.json"), "utf8")) as Manifest;
      for (const origin of builtModules(join(fixtureRoot, "node_modules", ...name.split("/"), "dist"))) {
        for (const specifier of relativeSpecifiersOf(origin)) {
          const base = join(dirname(origin), specifier).replace(/\.js$/, "");
          // Found on disk, not in the build script's list of suffixes: a package missing from
          // that list is how 0.1.0 to 0.5.0 of expo-media gave phones the browser's code.
          const variants = [".native", ".web", ".ios", ".android"].filter((suffix) => existsSync(`${base}${suffix}.js`));
          if (variants.length === 0) continue;

          splitModules.add(`${name}: ${relative(join(fixtureRoot, "node_modules", name, "dist"), base)}`);
          const expected = PLATFORM_SUFFIXES[platform].map((suffix) => `${base}${suffix}.js`).find(existsSync);
          const actual = metroFileFor(origin, specifier, platform);
          if (actual !== expected) {
            wrong.push(
              `${relative(fixtureRoot, origin)}: ${JSON.stringify(specifier)} gives ${relative(dirname(base), actual)}`,
            );
          }
        }
      }
    }

    expect(wrong).toEqual([]);
    expect([...splitModules]).toEqual(
      expect.arrayContaining([
        "@mrmeg/expo-media: processing/imageCompression/compress",
        "@mrmeg/expo-media: processing/videoConversion/convert",
        "@mrmeg/expo-media: processing/videoThumbnailDeps",
      ]),
    );
  });
});
