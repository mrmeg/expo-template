import reactHooks from "eslint-plugin-react-hooks";
import typescriptEslint from "@typescript-eslint/eslint-plugin";
import globals from "globals";
import tsParser from "@typescript-eslint/parser";
import path from "node:path";
import { fileURLToPath } from "node:url";
import js from "@eslint/js";
import { FlatCompat } from "@eslint/eslintrc";
import expoUi from "@mrmeg/eslint-plugin-expo-ui";

import { loadOpsLint } from "./scripts/lib/loadOpsLint.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// The operations layer rules (`@mrmeg/ops/eslint`); scripts/lib/loadOpsLint.mjs
// loads them from source in this monorepo, where the package has no `dist`.
const opsLint = await loadOpsLint();
const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

export default [
  {
    ignores: [
      "android/**/*",
      "ios/**/*",
      "dist/**/*",
      "drizzle/**/*",
      // Scratch Postgres data from `bun run db:local`.
      ".pg/**/*",
      "node_modules/**/*",
      // Deployable Cloudflare Workers: workerd globals, no React, and their own
      // tsconfig. This config's browser globals and React rules do not apply.
      "workers/**/*",
      // Agent eval fixtures: reference and deliberately bad solutions that
      // import packages only the eval fixture app installs.
      "evals/**/*",
      // The NitroUI app: its own package, tsconfig and typecheck (nitro-app/README.md).
      "nitro-app/**/*",
      // The web app: its own package, tsconfig and typecheck (web-app/README.md).
      "web-app/**/*",
    ],
  },
  ...compat.extends(
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended",
  ),
  // React Compiler is enabled (app.config.ts `experiments.reactCompiler`), so
  // Rules-of-React violations now decide whether a component gets memoized.
  // `recommended-latest` bundles the compiler diagnostics with the classic
  // hooks rules; keep it ahead of the local block so overrides below win.
  reactHooks.configs.flat["recommended-latest"],
  {
    plugins: {
      "@typescript-eslint": typescriptEslint,
    },

    languageOptions: {
      globals: {
        ...Object.fromEntries(
          Object.entries(globals.browser).filter(([key]) => key.trim() === key),
        ),
      },

      parser: tsParser,
      ecmaVersion: "latest",
      sourceType: "module",
    },

    rules: {
      "no-unused-expressions": "off",
      "@typescript-eslint/no-unused-expressions": "off",
      "@/indent": ["warn", 2],
      "@typescript-eslint/no-unused-vars": "warn",
      "@typescript-eslint/no-require-imports": "off",
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/ban-ts-comment": "off",
      indent: "off",
      "linebreak-style": "off",
      quotes: ["warn", "double"],
      semi: ["error", "always"],
    },
  },
  // `server/` runs on Node and Bun: its CommonJS files (`rateLimits.js`,
  // `ffmpegWorker.js`) and their Jest suites need those globals, not a
  // browser's.
  {
    files: ["server/**/*.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { ...globals.node },
    },
  },
  {
    files: ["server/**/__tests__/**/*.js"],
    languageOptions: { globals: { ...globals.jest } },
  },
  // Design-system rules: raw colors, off-scale spacing, appearance overrides on
  // design-system components, and raw primitives where a wrapper exists. Each
  // message names the token, variant, or component to use instead.
  //
  // `packages/**` stays outside: the design system is where the tokens, presets,
  // and wrappers are implemented. `__tests__` stay outside so fixtures may use
  // raw values.
  {
    files: ["app/**/*.{ts,tsx}", "client/**/*.{ts,tsx}", "shared/**/*.{ts,tsx}"],
    ignores: ["**/__tests__/**", "**/*.test.{ts,tsx}"],
    ...expoUi.configs.recommended,
    settings: {
      ...expoUi.configs.recommended.settings,
      "expo-ui": { uiSourceDir: "packages/ui/src" },
    },
  },
  // The operations layers (`@mrmeg/ops/eslint`, packages/ops/README.md →
  // Layers): `core/` holds operation definitions and pure rules (zod and the
  // `@mrmeg/ops` root only), `client/logic/` framework-free client code,
  // `server/` handlers and the runtime, `client/` and `app/` views that never
  // value-import `server/`. After the TypeScript parser block, which it needs.
  ...opsLint(),
];
