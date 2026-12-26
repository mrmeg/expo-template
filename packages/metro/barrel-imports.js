/**
 * `@mrmeg/expo-metro/barrel-imports` — a Babel plugin that points imports of a
 * barrel at the module that defines each export.
 *
 * Tree shaking keeps every export of a barrel a CommonJS module requires, because
 * `require()` can reach any of them. `expo-router` ships CommonJS, so its
 * `_reactnative().View` holds all of react-native-web's index (VirtualizedList,
 * SectionList, Modal, CheckBox...); `views/Toast.js` reading one hook from
 * `react-navigation/bottom-tabs` holds every tab view; and `exports.js` holds Tabs
 * and previews for an app that imports only `Stack`.
 *
 * Rewritten, when every use of the binding in the file is a plain named read:
 *
 *   function _reactnative() {             // removed
 *     const data = require("react-native"); ...
 *   }
 *   _reactnative().View                   // require("react-native-web/dist/exports/View").default
 *
 *   const tabs = require("../bottom-tabs");   // inside a listed package, removed
 *   tabs.useBottomTabBarHeight                // require("../bottom-tabs/utils/useBottomTabBarHeight").useBottomTabBarHeight
 *
 *   import { Stack } from "expo-router";  // import { default as Stack } from "expo-router/build/layouts/StackClient"
 *
 * A relative target counts as a barrel only if its top level does nothing but
 * declare re-exports (`isPureBarrel`), so no side effect of the barrel itself is
 * skipped. The modules it re-exports are not checked: one that another module needs
 * to have run no longer runs unless something imports it. `expo-router` has none
 * that matter; check a package before adding it to `packages`. Any other use of a binding (a computed key, the value passed around, an unknown name)
 * leaves it on the barrel. The failure mode is shipping too much, never breaking,
 * and `bun run first-load` is what notices.
 *
 * Client production bundles only: see `shouldRewriteBarrels`.
 */

const fs = require("fs");
const path = require("path");

/** Packages whose own relative barrels are followed. They must ship compiled CommonJS. */
const DEFAULT_PACKAGES = ["expo-router"];

const INTEROP_WRAPPERS = new Set([
  "_interop_require_wildcard",
  "_interopRequireWildcard",
  "__importStar",
  "__toESM",
]);

function packageDir(name, from) {
  try {
    return path.dirname(require.resolve(`${name}/package.json`, { paths: [from] }));
  } catch {
    return null;
  }
}

/** `export { default as View } from './exports/View'` lines of react-native-web's index. */
function readReactNativeWebExports(from) {
  const dir = packageDir("react-native-web", from);
  if (!dir) return null;
  let source;
  try {
    source = fs.readFileSync(path.join(dir, "dist/index.js"), "utf8");
  } catch {
    return null;
  }
  const names = new Map();
  for (const match of source.matchAll(/export\s*\{\s*default as (\w+)\s*\}\s*from\s*'\.\/(exports\/\w+)'/g)) {
    names.set(match[1], { request: `react-native-web/dist/${match[2]}`, exportName: "default" });
  }
  // Too few means the index changed shape; `View` is the one no version drops.
  return names.size >= 20 && names.has("View") ? names : null;
}

/**
 * `export { a, b as c, default as D } from './x'` lines of an ES module index, as
 * deep requests. Only named re-exports count: an `export *` is not followed, so its
 * names stay on the barrel.
 */
function readEsModuleIndex(packageName, indexPath, from) {
  const dir = packageDir(packageName, from);
  if (!dir) return null;
  let source;
  try {
    source = fs.readFileSync(path.join(dir, indexPath), "utf8");
  } catch {
    return null;
  }
  const names = new Map();
  const base = path.posix.dirname(indexPath);
  for (const match of source.matchAll(/export\s*\{([^}]*)\}\s*from\s*'(\.[^']+)'/g)) {
    const request = `${packageName}/${path.posix.join(base, match[2])}`;
    for (const part of match[1].split(",")) {
      const [exportName, alias] = part.trim().split(/\s+as\s+/);
      if (exportName) names.set(alias ?? exportName, { request, exportName });
    }
  }
  return names.size > 0 ? names : null;
}

/** The file a relative request loads on web, `.web.js` first as Metro would. */
function resolveRelative(fromFile, request) {
  const base = path.resolve(path.dirname(fromFile), request);
  const candidates = [`${base}.web.js`, `${base}.js`, path.join(base, "index.web.js"), path.join(base, "index.js"), base];
  return candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile()) ?? null;
}

const parsedModules = new Map();

/** What a compiled CommonJS module re-exports: its getters, its `export *`s, and the bindings they read. */
function parseCompiledModule(file) {
  const cached = parsedModules.get(file);
  if (cached) return cached;
  const source = fs.readFileSync(file, "utf8");
  const bindings = new Map();
  const requireForm = String.raw`(?:\/\*#__PURE__\*\/\s*)?(?:\w+\()?(?:_export_star\()?require\("(\.[^"]+)"\)`;
  for (const match of source.matchAll(new RegExp(String.raw`(?:const|var|let)\s+(\w+)\s*=\s*${requireForm}`, "g"))) {
    bindings.set(match[1], match[2]);
  }
  for (const match of source.matchAll(new RegExp(String.raw`function\s+(\w+)\(\)\s*\{\s*const data = ${requireForm}`, "g"))) {
    bindings.set(match[1], match[2]);
  }
  const getters = new Map();
  for (const match of source.matchAll(
    /(?:get (\w+) \(\) \{|"(\w+)", \{\s*enumerable: true,\s*get: function\(\) \{)\s*return (\w+)(\(\))?(?:\.(\w+))?;/g,
  )) {
    getters.set(match[1] ?? match[2], { binding: match[3], member: match[5] ?? null });
  }
  const stars = [...source.matchAll(/__export\(require\("(\.[^"]+)"\)\)/g)].map((match) => match[1]);
  const parsed = { bindings, getters, stars, source };
  parsedModules.set(file, parsed);
  return parsed;
}

/**
 * Whether a compiled module's top level only declares re-exports. Everything but
 * the forms a TypeScript-to-CommonJS build writes for `export ... from` disqualifies
 * it: a bare `require("./x")`, a registration call, a module-scope `const` that
 * computes something.
 */
function isPureBarrel(file) {
  const { source, getters, stars } = parseCompiledModule(file);
  if (getters.size + stars.length === 0) return false;
  const body = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  let depth = 0;
  let statement = "";
  const topLevel = [];
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (char === '"' || char === "'" || char === "`") {
      const close = body.indexOf(char, index + 1);
      if (close === -1) return false;
      statement += body.slice(index, close + 1);
      index = close;
      continue;
    }
    if (char === "{" || char === "(" || char === "[") depth += 1;
    if (char === "}" || char === ")" || char === "]") depth -= 1;
    statement += char;
    const endsFunction = char === "}" && depth === 0 && /^\s*function\b/.test(statement);
    if ((char === ";" && depth === 0) || endsFunction) {
      topLevel.push(statement.trim());
      statement = "";
    }
  }
  if (statement.trim()) topLevel.push(statement.trim());
  return topLevel.every(
    (line) =>
      line === '"use strict";' ||
      /^function\s/.test(line) ||
      /^Object\.defineProperty\(exports,/.test(line) ||
      /^0 &&/.test(line) ||
      /^_export\(exports,/.test(line) ||
      /^_export_star\(require\("\.[^"]+"\), exports\);$/.test(line) ||
      /^const \w+ =\s*(?:\w+\()?(?:_export_star\()?require\("\.[^"]+"\)(?:, exports\))?\)?;$/.test(line) ||
      // An alias of, or a list of, values read off required modules.
      /^const \w+ = \w+\.[\w.]+;$/.test(line) ||
      /^const \w+ = \[[\s\w.,]*\];$/.test(line),
  );
}

/**
 * The module that gives `file` its export `name`, following pure barrels only, or
 * null when `file` has no such export.
 */
function findDefinition(file, name, seen = new Set()) {
  const key = `${file}\0${name}`;
  if (seen.has(key)) return null;
  seen.add(key);
  const { bindings, getters, stars } = parseCompiledModule(file);
  const getter = getters.get(name);
  if (getter) {
    const request = bindings.get(getter.binding);
    const target = request && getter.member ? resolveRelative(file, request) : null;
    if (!target) return { file, exportName: name };
    if (!isPureBarrel(target)) return { file: target, exportName: getter.member };
    return findDefinition(target, getter.member, seen) ?? { file: target, exportName: getter.member };
  }
  if (name !== "default") {
    for (const star of stars) {
      const target = resolveRelative(file, star);
      if (!target) continue;
      const found = findDefinition(target, name, seen);
      if (found) return found;
    }
  }
  return null;
}

const stripExtension = (file) => file.replace(/(?:\.web)?\.js$/, "").replace(/\/index$/, "");

/** `expo-router`'s public exports, each pointing at the module that defines it. */
function readExpoRouterExports(from) {
  const dir = packageDir("expo-router", from);
  if (!dir) return null;
  const index = path.join(dir, "build/index.js");
  if (!fs.existsSync(index)) return null;
  const names = new Map();
  const visit = (file, seen) => {
    if (seen.has(file)) return;
    seen.add(file);
    const { getters, stars } = parseCompiledModule(file);
    for (const name of getters.keys()) {
      if (name === "default" || names.has(name)) continue;
      const definition = findDefinition(file, name);
      if (!definition) continue;
      names.set(name, {
        // `/index` stays: the package's `exports` maps `./build/*` to `./build/*.js`, not to a folder.
        request: `expo-router/${path.relative(dir, definition.file).replace(/\\/g, "/").replace(/(?:\.web)?\.js$/, "")}`,
        exportName: definition.exportName,
      });
    }
    for (const star of stars) {
      const target = resolveRelative(file, star);
      if (target) visit(target, seen);
    }
  };
  visit(index, new Set());
  return names.has("Stack") && names.has("useRouter") && names.has("Link") ? names : null;
}

const READERS = {
  "react-native": readReactNativeWebExports,
  "react-native-screens": (from) => {
    const names = readEsModuleIndex("react-native-screens", "lib/module/index.js", from);
    // Its index only adds an import of a TurboModule spec that is empty on web.
    return names?.has("featureFlags") ? names : null;
  },
  "expo-router": readExpoRouterExports,
};

const tables = new Map();

function tableFor(barrel, root) {
  const key = `${barrel}\0${root}`;
  if (!tables.has(key)) {
    let table = null;
    try {
      table = READERS[barrel](root);
    } catch {
      table = null;
    }
    tables.set(key, table);
  }
  return tables.get(key);
}

/** The request of a `require("x")`, or an interop wrapper around one. */
function requiredRequest(t, node, scope) {
  let call = node;
  if (t.isCallExpression(call) && t.isIdentifier(call.callee) && INTEROP_WRAPPERS.has(call.callee.name)) {
    call = call.arguments[0];
  }
  if (!t.isCallExpression(call) || !t.isIdentifier(call.callee, { name: "require" })) return null;
  if (scope.hasBinding("require")) return null;
  const [argument] = call.arguments;
  return call.arguments.length === 1 && t.isStringLiteral(argument) ? argument.value : null;
}

/** The name -> target lookup for a required module, or null when it is not a barrel. */
function lookupFor(request, filename, root, packages) {
  if (Object.hasOwn(READERS, request)) {
    const table = tableFor(request, root);
    return table ? (name) => table.get(name) : null;
  }
  if (!request.startsWith(".") || !filename || !inListedPackage(filename, packages)) return null;
  const barrel = resolveRelative(filename, request);
  if (!barrel || !isPureBarrel(barrel)) return null;
  return (name) => {
    const definition = findDefinition(barrel, name);
    if (!definition) return null;
    let relative = path.relative(path.dirname(filename), definition.file).replace(/\\/g, "/");
    if (!relative.startsWith(".")) relative = `./${relative}`;
    return { request: stripExtension(relative), exportName: definition.exportName };
  };
}

function inListedPackage(filename, packages) {
  const normalized = filename.replace(/\\/g, "/");
  return packages.some((name) => normalized.includes(`/node_modules/${name}/`));
}

module.exports = function barrelImports({ types: t }) {
  /**
   * The rewrites for every `X.Name` / `X().Name` read of a binding, or null when a
   * use is anything else or a name has no target.
   */
  function collectMemberUses(binding, lookup, lazy) {
    const uses = [];
    for (const reference of binding.referencePaths) {
      const access = lazy ? reference.parentPath : reference;
      if (lazy && !(access.isCallExpression() && access.node.callee === reference.node && access.node.arguments.length === 0)) {
        return null;
      }
      const member = access.parentPath;
      if (!member.isMemberExpression() || member.node.object !== access.node || member.node.computed) return null;
      const target = lookup(member.node.property.name);
      if (!target) return null;
      // `X.Name = value` writes to the barrel, which a deep require cannot do.
      if (member.parentPath.isAssignmentExpression({ left: member.node })) return null;
      uses.push({ member, target });
    }
    return uses;
  }

  function rewriteUses(uses) {
    for (const { member, target } of uses) {
      member.replaceWith(
        t.memberExpression(
          t.callExpression(t.identifier("require"), [t.stringLiteral(target.request)]),
          t.identifier(target.exportName),
        ),
      );
    }
  }

  /**
   * Only the exact memo a TypeScript-to-CommonJS build writes, with no other way to
   * have behavior of its own:
   *   function _x() { const data = require("y"); _x = function() { return data; }; return data; }
   */
  function isLazyRequireMemo(statement) {
    const { params, id, body } = statement.node;
    if (params.length !== 0 || statement.node.async || statement.node.generator || body.body.length !== 3) return false;
    const [declaration, memo, result] = body.body;
    if (!t.isVariableDeclaration(declaration) || declaration.declarations.length !== 1) return false;
    const local = declaration.declarations[0].id;
    return (
      t.isIdentifier(local) &&
      t.isExpressionStatement(memo) &&
      t.isAssignmentExpression(memo.expression, { operator: "=" }) &&
      t.isIdentifier(memo.expression.left, { name: id.name }) &&
      t.isFunctionExpression(memo.expression.right) &&
      t.isReturnStatement(result) &&
      t.isIdentifier(result.argument, { name: local.name })
    );
  }

  function rewriteLazyRequire(statement, program, context) {
    if (!isLazyRequireMemo(statement)) return;
    const init = statement.node.body.body[0].declarations[0].init;
    const request = init && requiredRequest(t, init, program.scope);
    const lookup = request && lookupFor(request, context.filename, context.root, context.packages);
    if (!lookup) return;
    const name = statement.node.id.name;
    const binding = program.scope.getBinding(name);
    if (!binding) return;
    const uses = collectMemberUses(binding, lookup, true);
    if (!uses?.length) return;
    rewriteUses(uses);
    statement.remove();
    program.scope.removeBinding(name);
  }

  function rewriteEagerRequire(declarator, program, context) {
    const { id, init } = declarator.node;
    if (!t.isIdentifier(id) || !init) return;
    const request = requiredRequest(t, init, program.scope);
    const lookup = request && lookupFor(request, context.filename, context.root, context.packages);
    if (!lookup) return;
    const binding = program.scope.getBinding(id.name);
    if (!binding?.constant) return;
    const uses = collectMemberUses(binding, lookup, false);
    if (!uses?.length) return;
    rewriteUses(uses);
    declarator.remove();
    program.scope.removeBinding(id.name);
  }

  function rewriteRouterImport(statement, context) {
    const table = tableFor("expo-router", context.root);
    if (!table) return false;
    const replacements = [];
    const kept = [];
    for (const specifier of statement.node.specifiers) {
      const target =
        t.isImportSpecifier(specifier) && specifier.importKind !== "type" && t.isIdentifier(specifier.imported)
          ? table.get(specifier.imported.name)
          : null;
      if (!target) {
        kept.push(specifier);
        continue;
      }
      replacements.push(
        t.importDeclaration(
          [t.importSpecifier(t.identifier(specifier.local.name), t.identifier(target.exportName))],
          t.stringLiteral(target.request),
        ),
      );
    }
    if (replacements.length === 0) return false;
    statement.node.specifiers = kept;
    statement.insertAfter(replacements);
    if (kept.length === 0) statement.remove();
    return true;
  }

  return {
    name: "expo-metro-barrel-imports",
    visitor: {
      Program(program, state) {
        const context = {
          filename: state.filename,
          root: state.file.opts.root || state.cwd || process.cwd(),
          packages: state.opts.packages ?? DEFAULT_PACKAGES,
        };
        let recrawl = false;
        for (const statement of program.get("body")) {
          if (statement.isFunctionDeclaration() && statement.node.id) {
            rewriteLazyRequire(statement, program, context);
          } else if (statement.isVariableDeclaration()) {
            for (const declarator of statement.get("declarations")) rewriteEagerRequire(declarator, program, context);
          } else if (
            statement.isImportDeclaration() &&
            statement.node.importKind !== "type" &&
            // `react-native` imports belong to babel-preset-expo's own rewrite.
            statement.node.source.value === "expo-router"
          ) {
            recrawl = rewriteRouterImport(statement, context) || recrawl;
          }
        }
        if (recrawl) program.scope.crawl();
      },
    },
  };
};

/**
 * Whether a Babel caller is a production client bundle for web: the only build
 * that tree-shakes across chunks. Native has no splitting, server bundles are
 * never sent to a browser, and dev keeps the stock graph. Use it with
 * `api.caller` in `babel.config.js`.
 *
 * @param {{ platform?: string, isServer?: boolean, isDev?: boolean } | undefined} caller
 */
module.exports.shouldRewriteBarrels = (caller) =>
  caller?.platform === "web" && caller?.isServer !== true && caller?.isDev === false;

module.exports.findDefinition = findDefinition;
module.exports.isPureBarrel = isPureBarrel;
module.exports.readReactNativeWebExports = readReactNativeWebExports;
module.exports.readEsModuleIndex = readEsModuleIndex;
module.exports.readExpoRouterExports = readExpoRouterExports;
