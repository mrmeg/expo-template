/**
 * `@mrmeg/ops/eslint`: the layer rules an app built on operations keeps, as
 * flat-config objects. In `eslint.config.mjs`, spread them after the app's
 * own config: `export default [...appConfig, ...opsLint()]`.
 *
 * Needs ESLint 9 or later (an optional peer: nothing else in the package
 * loads it) and a parser for the app's TypeScript, which the app's own config
 * already sets. Every message names the fix.
 */
import type { ESLint, Linter, Rule } from "eslint";

import { DEFAULT_ALIASES, DEFAULT_FOLDERS, DEFAULT_LOADER_FILES, type LayerFolders, type LayerOptions } from "./layers";
import { noLooseOutput, refuseWithCtx } from "./rules/handler-rules";
import { clientLogicImports, coreImports, definitionNoServerImports, noClientInServer, noServerInClient } from "./rules/layer-rules";

export type { LayerFolders };

export interface OpsLintOptions extends LayerOptions {
  /** Files the rules lint. Default: every JavaScript and TypeScript file. */
  files?: string[];
  /** Files left out. Default: tests (`__tests__/`, `*.test.*`, `*.spec.*`), which may import across layers. */
  ignores?: string[];
}

const rules: Record<string, Rule.RuleModule> = {
  "core-imports": coreImports,
  "client-logic-imports": clientLogicImports,
  "no-server-in-client": noServerInClient,
  "no-client-in-server": noClientInServer,
  "definition-no-server-imports": definitionNoServerImports,
  "no-loose-output": noLooseOutput,
  "refuse-with-ctx": refuseWithCtx,
};

/**
 * The rules as a plugin, the same object for every `opsLint()` call (flat
 * config refuses two different objects under one plugin name). Register it
 * as `ops` to set a rule's level or options yourself.
 */
export const plugin: ESLint.Plugin = { meta: { name: "@mrmeg/ops" }, rules };

const DEFAULT_FILES = ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"];
const DEFAULT_IGNORES = ["**/__tests__/**", "**/*.test.*", "**/*.spec.*"];

/**
 * The flat-config objects for the layer rules, under the plugin name `ops`.
 * The folder names default to `core`, `client/logic`, `client`, `app`,
 * `app/api` and `server`, relative to `root` (default: ESLint's working
 * directory); `aliases` (default `{ "@/": "" }`) maps import aliases to
 * folders, so `@/server/db` is seen as `server/db`; `loaderFiles` (default
 * `["loader.ts", "*.loader.ts"]`) names the web loader modules that may
 * import `server/`; `corePackages` (default none) names package entries
 * `core/` may import besides zod and `@mrmeg/ops`.
 */
export function opsLint(options: OpsLintOptions = {}): Linter.Config[] {
  const layers: LayerOptions = {
    ...DEFAULT_FOLDERS,
    ...Object.fromEntries(Object.keys(DEFAULT_FOLDERS).flatMap((key) => (options[key as keyof LayerFolders] ? [[key, options[key as keyof LayerFolders]]] : []))),
    aliases: options.aliases ?? DEFAULT_ALIASES,
    loaderFiles: options.loaderFiles ?? [...DEFAULT_LOADER_FILES],
    ...(options.corePackages ? { corePackages: options.corePackages } : {}),
    ...(options.root ? { root: options.root } : {}),
  };
  return [
    {
      name: "@mrmeg/ops/layers",
      files: options.files ?? DEFAULT_FILES,
      ignores: options.ignores ?? DEFAULT_IGNORES,
      plugins: { ops: plugin },
      rules: {
        "ops/core-imports": ["error", layers],
        "ops/client-logic-imports": ["error", layers],
        "ops/no-server-in-client": ["error", layers],
        "ops/no-client-in-server": ["error", layers],
        "ops/definition-no-server-imports": ["error", layers],
        "ops/no-loose-output": "error",
        "ops/refuse-with-ctx": "error",
      },
    },
  ];
}
