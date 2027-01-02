/**
 * The import rules between layers:
 *
 * - `ops/core-imports`: `core/` imports only zod, the `@mrmeg/ops` root entry,
 *   the entries named by `corePackages` and relative paths inside `core/`.
 * - `ops/client-logic-imports`: `client/logic/` imports no framework.
 * - `ops/no-server-in-client`: `client/` and non-API `app/` files make no
 *   value import from `server/` (a type-only import is fine), except a web
 *   loader module, named by `loaderFiles`, which runs only on the server.
 * - `ops/no-client-in-server`: `server/` imports nothing from `client/` or
 *   from `app/` outside `app/api/`.
 * - `ops/definition-no-server-imports`: a file that calls `defineOperation`
 *   imports only what `core/` may.
 *
 * Each reads the folder names from its options (`LayerOptions`).
 */
import type { Rule } from "eslint";

import { calleeName, importListeners, mergeListeners, type AstNode, type FoundImport } from "../imports";
import {
  LAYER_OPTIONS_SCHEMA,
  importTarget,
  inFolder,
  isAppServerFile,
  isAppViewFile,
  isLoaderFile,
  isPackage,
  projectPath,
  resolveLayers,
  type LayerOptions,
  type ResolvedLayers,
} from "../layers";

interface FileContext {
  layers: ResolvedLayers;
  /** The file relative to the root; null when it is outside the root. */
  path: string | null;
}

function fileContext(context: Rule.RuleContext): FileContext {
  const layers = resolveLayers(context.options[0] as LayerOptions | undefined, context.cwd);
  return { layers, path: projectPath(layers, context.filename, context.cwd) };
}

/** Folder names for messages: `core/`. */
function folderData(layers: ResolvedLayers): Record<string, string> {
  const f = layers.folders;
  return { core: `${f.core}/`, clientLogic: `${f.clientLogic}/`, client: `${f.client}/`, app: `${f.app}/`, appApi: `${f.appApi}/`, server: `${f.server}/` };
}

type CoreProblem = "outside" | "opsEntry" | "aliasInCore";

/**
 * What `core/` may import: zod (and its own subpaths), the `@mrmeg/ops` root
 * entry, and files inside `core/`. From inside `core/` those must be relative
 * paths; a definitions file elsewhere may reach `core/` through an alias too.
 */
function coreProblem(layers: ResolvedLayers, fromPath: string, source: string): CoreProblem | null {
  const target = importTarget(layers, fromPath, source);
  if (target.kind === "package") {
    if (isPackage(source, "zod") || source === "@mrmeg/ops" || layers.corePackages.includes(source)) return null;
    return isPackage(source, "@mrmeg/ops") ? "opsEntry" : "outside";
  }
  if (!inFolder(target.path, layers.folders.core)) return "outside";
  if (target.via === "alias" && inFolder(fromPath, layers.folders.core)) return "aliasInCore";
  return null;
}

function aliasOf(layers: ResolvedLayers, source: string): string {
  return layers.aliases.find(([prefix]) => source.startsWith(prefix))?.[0] ?? source;
}

export const coreImports: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "core/ imports only zod, the @mrmeg/ops root entry and files inside core/" },
    schema: LAYER_OPTIONS_SCHEMA,
    messages: {
      outside:
        "`{{source}}` is outside what {{core}} may import. {{core}} holds operation definitions and pure rules, and imports only zod, `@mrmeg/ops` and files inside {{core}}, so the app, the server and other apps can all load it. Move what this needs into {{core}}, or move this code out of {{core}} (handlers to {{server}}, views to {{client}}).",
      opsEntry:
        "{{core}} may import the `@mrmeg/ops` root entry only, and `{{source}}` is not portable. Bind handlers (`@mrmeg/ops/server`) in {{server}} and call operations (`@mrmeg/ops/client`) from {{clientLogic}} or {{client}}.",
      aliasInCore:
        "Import `{{source}}` by a relative path: {{core}} is also loaded outside this app (by path, as a package), where the `{{alias}}` alias means nothing.",
    },
  },
  create(context) {
    const { layers, path } = fileContext(context);
    if (path === null || !inFolder(path, layers.folders.core)) return {};
    return importListeners(({ node, source }) => {
      const problem = coreProblem(layers, path, source);
      if (problem) context.report({ node: node as never, messageId: problem, data: { ...folderData(layers), source, alias: aliasOf(layers, source) } });
    });
  },
};

/** The frameworks `client/logic/` stays free of, each with its subpaths. `expo*` is `expo`, `expo-…` and `@expo/…`. */
function isFramework(source: string): boolean {
  return (
    isPackage(source, "react") ||
    isPackage(source, "react-dom") ||
    isPackage(source, "react-native") ||
    isPackage(source, "expo") ||
    source.startsWith("expo-") ||
    source.startsWith("@expo/") ||
    isPackage(source, "@tanstack/react-query") ||
    isPackage(source, "@mrmeg/expo-ui")
  );
}

export const clientLogicImports: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "client/logic/ imports no React, React Native, Expo, TanStack Query or design-system code" },
    schema: LAYER_OPTIONS_SCHEMA,
    messages: {
      framework:
        "{{clientLogic}} holds framework-free modules that run in a plain test, so it may not import `{{source}}`. Keep this module pure (it may import {{core}} and `@mrmeg/ops/client`) and move the part that needs `{{source}}` into a hook or a view in {{client}}.",
    },
  },
  create(context) {
    const { layers, path } = fileContext(context);
    if (path === null || !inFolder(path, layers.folders.clientLogic)) return {};
    return importListeners(({ node, source }) => {
      if (importTarget(layers, path, source).kind === "package" && isFramework(source)) {
        context.report({ node: node as never, messageId: "framework", data: { ...folderData(layers), source } });
      }
    });
  },
};

export const noServerInClient: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "client/ and app/ (outside app/api/) make no value import from server/, except web loader modules" },
    schema: LAYER_OPTIONS_SCHEMA,
    messages: {
      serverValue:
        "`{{source}}` is server code, and {{layer}} is bundled into the app, so a value import would ship it there. Call it through its operation (`ops.call(definition, input)`), import only its types (`import type`), or move what both sides need into {{core}}.",
    },
  },
  create(context) {
    const { layers, path } = fileContext(context);
    if (path === null) return {};
    const layer = inFolder(path, layers.folders.client) ? layers.folders.client : isAppViewFile(layers, path) ? layers.folders.app : null;
    // A web loader runs on the server only: it may load server code to run an operation in-process.
    if (layer === null || isLoaderFile(layers, path)) return {};
    return importListeners(({ node, source, typeOnly }) => {
      if (typeOnly) return;
      const target = importTarget(layers, path, source);
      if (target.kind === "project" && inFolder(target.path, layers.folders.server)) {
        context.report({ node: node as never, messageId: "serverValue", data: { ...folderData(layers), source, layer: `${layer}/` } });
      }
    });
  },
};

export const noClientInServer: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "server/ imports nothing from client/ or from app/ outside app/api/" },
    schema: LAYER_OPTIONS_SCHEMA,
    messages: {
      appCode:
        "{{server}} may not import `{{source}}`: {{client}} and {{app}} (outside {{appApi}}) are views and bindings, bundled into the app. Move what both sides need into {{core}}.",
    },
  },
  create(context) {
    const { layers, path } = fileContext(context);
    if (path === null || !inFolder(path, layers.folders.server)) return {};
    return importListeners(({ node, source }) => {
      const target = importTarget(layers, path, source);
      if (target.kind !== "project") return;
      if (inFolder(target.path, layers.folders.client) || isAppViewFile(layers, target.path)) {
        context.report({ node: node as never, messageId: "appCode", data: { ...folderData(layers), source } });
      }
    });
  },
};

export const definitionNoServerImports: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "a file that calls defineOperation imports only zod, the @mrmeg/ops root entry and files inside core/" },
    schema: LAYER_OPTIONS_SCHEMA,
    messages: {
      definitionImport:
        "This file calls defineOperation, so the app and every other caller import it, and `{{source}}` would come along. A definitions file imports only zod, `@mrmeg/ops` and files inside {{core}}: move the code that needs `{{source}}` into the operation's handler in {{server}}.",
    },
  },
  create(context) {
    const { layers, path } = fileContext(context);
    // Inside core/, ops/core-imports already holds every import to this.
    if (path === null || inFolder(path, layers.folders.core)) return {};
    const imports: FoundImport[] = [];
    let defines = false;
    return mergeListeners(
      importListeners((entry) => imports.push(entry)),
      {
        CallExpression(node) {
          if (calleeName(node as unknown as AstNode) === "defineOperation") defines = true;
        },
        "Program:exit"() {
          if (!defines) return;
          for (const { node, source } of imports) {
            if (coreProblem(layers, path, source) === null) continue;
            context.report({ node: node as never, messageId: "definitionImport", data: { ...folderData(layers), source } });
          }
        },
      },
    );
  },
};
