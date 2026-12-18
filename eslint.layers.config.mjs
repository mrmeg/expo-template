/**
 * The operations layer rules alone, over the whole app: `bun run lint:layers`
 * (a verify gate) lints `app/`, `client/`, `core/` and `server/` with this
 * config and nothing else, so no other rule's findings ride along.
 *
 * `core/` takes only zod and the `@mrmeg/ops` root, `client/logic/` no
 * framework, `server/` nothing from `client/` or a non-API `app/` file, and
 * `client/` and non-API `app/` files no value import from `server/`, except a
 * web loader module (`loader.ts`, `*.loader.ts`), which runs only on the
 * server. `bun run lint` runs the same rules with the app's others over the
 * folders it covers (`eslint.config.mjs`).
 */
import tsParser from "@typescript-eslint/parser";

import { loadOpsLint } from "./scripts/lib/loadOpsLint.mjs";

const opsLint = await loadOpsLint();

export default [
  {
    ignores: [
      "android/**/*",
      "ios/**/*",
      "dist/**/*",
      "drizzle/**/*",
      ".pg/**/*",
      "node_modules/**/*",
      "workers/**/*",
      "evals/**/*",
      // The NitroUI app: its own package, tsconfig and typecheck (nitro-app/README.md).
      "nitro-app/**/*",
      // The web app: its own package, tsconfig and typecheck (web-app/README.md).
      "web-app/**/*",
    ],
  },
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    languageOptions: {
      parser: tsParser,
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  ...opsLint(),
];
