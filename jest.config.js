/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",

  // The UI kit's Jest setup, the one line its README gives apps: stubs for
  // Reanimated, AsyncStorage and the keyboard controller.
  setupFiles: ["@mrmeg/expo-ui/jest-setup"],

  // Setup files run after test environment is set up. The template's own mocks;
  // its keyboard-controller mock replaces the kit setup's.
  setupFilesAfterEnv: ["<rootDir>/test/setup.ts"],

  // The `@/*` alias from tsconfig. Workspace packages are not mapped: they
  // resolve through their own `exports` maps, and the resolver below enables the
  // repo-only `@mrmeg/source` condition that points those maps at `src`.
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
  },

  // The React Native preset's resolver plus the `@mrmeg/source` export
  // condition (see test/resolver.js for why it cannot be a
  // `testEnvironmentOptions.customExportConditions` entry).
  resolver: "<rootDir>/test/resolver.js",

  // Transform files with babel. The `@mrmeg` packages matter only to a copy of the
  // template that installs them from npm, where they are ES modules too. `postgres` 4 and `standard-navigation` (behind
  // `expo-router/testing-library`) ship as ES modules only, which Jest cannot
  // load as they are.
  transformIgnorePatterns: [
    "node_modules/(?!((\\.bun/[^/]+/node_modules/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|@rn-primitives/.*|@mrmeg/.*|@unimodules/.*|unimodules|sentry-expo|native-base|postgres/|standard-navigation/)))",
  ],

  // Test file patterns
  testMatch: [
    "**/__tests__/**/*.test.[jt]s?(x)",
    "**/?(*.)+(spec|test).[jt]s?(x)",
  ],

  // Files to ignore during testing
  //
  // `workers/` holds deployable Cloudflare Workers whose only runtime is
  // workerd. They have no jest-expo-compatible tests and their bundled
  // dependencies (wrangler) must not be walked by the app suite.
  //
  // `evals/` is the agent eval set: task fixtures (good and bad reference
  // solutions) that are source text for the harness, not tests. Their checks run
  // from `scripts/__tests__/agentEvals.test.ts`.
  testPathIgnorePatterns: [
    "<rootDir>/node_modules/",
    "<rootDir>/dist/",
    "<rootDir>/workers/",
    "<rootDir>/evals/",
    "<rootDir>/.pg/",
  ],

  // Keep the eval fixtures, and the scratch Postgres data directory
  // (`bun run db:local`, `.pg/`), out of the haste map as well.
  modulePathIgnorePatterns: ["<rootDir>/evals/", "<rootDir>/.pg/"],

  // Coverage configuration
  //
  // Covers both client-side code (the existing UI, features, hooks, and
  // stores) and the server-contract seams the night-shift specs kept
  // uncovering. API routes under `app/api/**` and the Express wiring under
  // `server/**` are included so CI flags drift in CORS, rate limiting,
  // auth bootstrap, or the FFmpeg worker path — the recurring failure
  // modes, not just happy-path UI.
  collectCoverageFrom: [
    "client/**/*.{ts,tsx}",
    "app/api/**/*.{ts,tsx}",
    "server/**/*.{js,ts}",
    "shared/**/*.{ts,tsx}",
    "packages/ui/src/**/*.{ts,tsx}",
    "packages/media/src/**/*.{ts,tsx}",
    "packages/purchases/src/**/*.{ts,tsx}",
    "packages/analytics/src/**/*.{ts,tsx}",
    "packages/ops/src/**/*.{ts,tsx}",
    "packages/email/src/**/*.ts",
    "packages/platform/src/**/*.{ts,cjs}",
    "!client/**/*.d.ts",
    "!client/**/index.ts",
    "!app/api/**/index.ts",
    "!server/**/*.test.{js,ts}",
    "!shared/**/*.d.ts",
    "!packages/ui/src/**/index.ts",
    "!packages/media/src/**/index.ts",
    "!packages/purchases/src/**/index.ts",
    // Only the barrels: analytics' web/, native/ and cli/ index files are the implementations.
    "!packages/analytics/src/index.ts",
    "!packages/analytics/src/metrics/index.ts",
    "!packages/analytics/src/server/index.ts",
    "!packages/analytics/src/server/queries/index.ts",
    // Only the barrels: ops' other index files (client/, http/, mcp/, …) are the implementations.
    "!packages/ops/src/index.ts",
    "!packages/ops/src/server/index.ts",
    // Only the barrels.
    "!packages/email/src/index.ts",
    "!packages/email/src/templates/index.ts",
    "!**/__tests__/**",
    "!**/node_modules/**",
    "!**/dist/**",
  ],

  // Coverage thresholds (optional - uncomment to enforce)
  // coverageThreshold: {
  //   global: {
  //     branches: 50,
  //     functions: 50,
  //     lines: 50,
  //     statements: 50,
  //   },
  // },

  // Clear mocks between tests
  clearMocks: true,

  // Restore mocks between tests
  restoreMocks: true,
};
