/* global require, module */
/**
 * Resolver rules behind the stub and dedupe blocks in `metro.config.js`.
 *
 * Plain functions over the values Metro hands a resolver (module name, origin
 * path, platform, `dev`, environment), so the selection logic is unit-tested in
 * `metro/__tests__/resolverRules.test.js` without starting Metro. Every rule
 * errs toward shipping code: when a condition is not certain, the module
 * resolves normally. See docs/bundle-analysis.md ("Resolver Stubs and
 * Dedupes") for what each rule saves.
 */

const path = require("path");
// Shared with the package so there is one implementation of each.
const { isServerEnvironment, packageOfModulePath } = require("@mrmeg/expo-metro");

function matchesPackage(moduleName, packageName) {
  return moduleName === packageName || moduleName.startsWith(`${packageName}/`);
}

/** `filePath` relative to each project root, POSIX-style (roots: the path and its realpath). */
function toProjectPaths(projectRoots, filePath) {
  return new Set(
    projectRoots.map((root) => path.relative(root, filePath).split(path.sep).join("/"))
  );
}

// ---------------------------------------------------------------------------
// Optional native integrations
// ---------------------------------------------------------------------------

/**
 * Optional SDKs that iOS/Android production bundles leave out while their env
 * is blank.
 *
 * On web each SDK sits behind one `import()` and ships as a lazy chunk that
 * loads only when the env selects it. Native bundles have no code splitting,
 * so Metro inlines the `import()` target and every native build carried all
 * three SDKs, although the runtime gate never loads them without their env.
 *
 * `env` is what the runtime gate reads; the SDK is left out when any of those
 * variables is unset or empty (the gate would not load it). `importers` are the
 * app modules that import the SDK, each reachable only through that gate. Only
 * their imports are stubbed: the SDK imported from anywhere else resolves
 * normally, so code outside the gate (`Sentry.wrap`, `Amplify.configure` at
 * module scope, …) keeps the real SDK instead of an empty module.
 *
 * Whitespace-only values keep the SDK even where the gate trims them (auth), so
 * the stub can never disagree with a gate that would load it.
 */
const OPTIONAL_NATIVE_INTEGRATIONS = [
  {
    name: "Sentry",
    // client/lib/sentry.ts: loadSentry() imports the SDK only for a truthy DSN.
    env: ["EXPO_PUBLIC_SENTRY_DSN"],
    packages: ["@sentry/react-native"],
    importers: ["client/lib/sentry.ts"],
  },
  {
    name: "AWS Amplify (Cognito)",
    // getAuthProvider() selects Cognito only when both user-pool vars are set;
    // cognitoClient.ts reaches the SDK only through `import("./cognitoSdk")`.
    env: ["EXPO_PUBLIC_USER_POOL_ID", "EXPO_PUBLIC_USER_POOL_CLIENT_ID"],
    packages: ["aws-amplify"],
    importers: ["client/features/auth/provider/cognitoSdk.ts"],
  },
  {
    name: "Clerk",
    // getAuthProvider() selects Clerk only with a publishable key; both files
    // are reached only through `import("./clerkClient")`.
    env: ["EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY"],
    packages: ["@clerk/clerk-expo"],
    importers: [
      "client/features/auth/provider/clerkClient.ts",
      "client/features/auth/provider/ClerkProviderBoundary.tsx",
    ],
  },
];

function isBlankEnv(value) {
  return value === undefined || value === "";
}

/** Integrations whose env keeps the runtime gate closed. */
function getOmittedIntegrations(env, integrations = OPTIONAL_NATIVE_INTEGRATIONS) {
  return integrations.filter((integration) =>
    integration.env.some((name) => isBlankEnv(env[name]))
  );
}

/** One build-log line naming the SDK a bundle left out and the blank env behind it. */
function describeOmittedIntegration(integration, platform, env) {
  const blank = integration.env.filter((name) => isBlankEnv(env[name]));
  return `› ${integration.name} left out of the ${platform} bundle: ${blank.join(", ")} ${
    blank.length === 1 ? "is" : "are"
  } blank`;
}

/**
 * Integrations the bundle leaves out. Production iOS/Android client bundles
 * only: dev bundles keep the SDKs so a `.env` edit still takes effect without
 * restarting Metro, web keeps its lazy chunks, and server bundles never contain
 * these SDKs.
 */
function getOmittedIntegrationsForBundle(
  { platform, dev, environment, env },
  integrations = OPTIONAL_NATIVE_INTEGRATIONS
) {
  if (dev || (platform !== "ios" && platform !== "android")) return [];
  if (isServerEnvironment(environment)) return [];
  return getOmittedIntegrations(env, integrations);
}

/** The integration whose SDK import should resolve to an empty module, or null. */
function getOmittedIntegrationFor(request, integrations = OPTIONAL_NATIVE_INTEGRATIONS) {
  const { moduleName, originModulePath, projectRoots } = request;
  if (!originModulePath) return null;

  const origin = toProjectPaths(projectRoots, originModulePath);
  return (
    getOmittedIntegrationsForBundle(request, integrations).find(
      (integration) =>
        integration.importers.some((importer) => origin.has(importer)) &&
        integration.packages.some((packageName) => matchesPackage(moduleName, packageName))
    ) ?? null
  );
}

// ---------------------------------------------------------------------------
// Route files for other platforms
// ---------------------------------------------------------------------------

const ROUTE_PLATFORM_EXTENSIONS = new Set(["android", "ios", "native", "web"]);

/**
 * Whether Expo Router ignores the route file on `platform`. Mirrors `getFileMeta`
 * in expo-router/build/getRoutesCore.js: a platform extension other than the
 * bundle's own — or `native`, when bundling web — gets specificity -1, so the
 * router never loads the module.
 */
function isRouteFileForOtherPlatform(filePath, platform) {
  const [, extension] = path
    .basename(filePath)
    .replace(/(\+api)?\.[jt]sx?$/, "")
    .split(".");
  if (!platform || !ROUTE_PLATFORM_EXTENSIONS.has(extension)) return false;
  return extension !== platform && !(extension === "native" && platform !== "web");
}

/**
 * A route file that Expo Router's `require.context` lists but never loads on
 * this platform. The router context's filter matches every platform's files, so
 * without this a `.native.tsx` route became a web chunk referenced from the
 * entry, and a `.web.tsx` route was compiled into the native bundle. Metro names
 * the context module `<directory>?ctx=<hash>` and lists its files by absolute
 * path; `routerRoots` holds the app directory (and its realpath).
 */
function isUnusedRouteFile({ moduleName, originModulePath, platform, routerRoots }) {
  if (!originModulePath || !path.isAbsolute(moduleName)) return false;
  return routerRoots.some(
    (root) =>
      originModulePath.startsWith(`${root}?ctx=`) &&
      moduleName.startsWith(`${root}${path.sep}`) &&
      isRouteFileForOtherPlatform(moduleName, platform)
  );
}

// ---------------------------------------------------------------------------
// Scoped dedupes
// ---------------------------------------------------------------------------

/**
 * Nested copies that Metro bundled next to the app-level install, collapsed
 * onto it for the one importer whose usage was checked against that version. A
 * future dependency that pins another major keeps its own copy.
 *
 * - `buffer`: `whatwg-url-without-unicode` (under `react-native-url-polyfill`)
 *   declares ^5.4.3 and calls only `Buffer.from` and `toString`, identical in
 *   the app's 6.0.3. Client bundles only: in server bundles `buffer` is Node's
 *   built-in.
 * - `react-native-url-polyfill`: `@clerk/clerk-expo` pins 2.0.0. The app's 3.0.0
 *   adds `URL.canParse` and reads the BlobModule constants through
 *   `getConstants()`, as the New Architecture requires; both install the same
 *   globals from `/auto`.
 * - `@react-native/normalize-colors`: `react-native-web` declares ^0.74.1. The
 *   app's copy (react-native, expo-router) exports the same `normalizeColor()`
 *   returning the same packed integers, plus an LRU cache and CSS Color 4 alpha
 *   syntax. Server bundles too, so server-rendered styles match hydration.
 *
 * `withIntegration`: the app-level copies of `buffer` and
 * `react-native-url-polyfill` reach a bundle only through
 * `@aws-amplify/react-native`. When a bundle leaves Amplify out, the nested copy
 * is the only one, and collapsing it would just swap it for the larger newer
 * release (+4 kB in a Clerk-only iOS bundle).
 */
const SCOPED_DEDUPES = [
  {
    packageName: "buffer",
    importers: ["whatwg-url-without-unicode"],
    clientOnly: true,
    withIntegration: "AWS Amplify (Cognito)",
  },
  {
    packageName: "react-native-url-polyfill",
    importers: ["@clerk/clerk-expo"],
    withIntegration: "AWS Amplify (Cognito)",
  },
  { packageName: "@react-native/normalize-colors", importers: ["react-native-web"] },
];

/**
 * `moduleName` rewritten onto the app-level copy when a scoped dedupe applies,
 * else null. `request` carries the bundle (`platform`, `dev`, `environment`,
 * `env`) so `withIntegration` entries can check that integration ships. Entries
 * without a `packagePath` (no app-level copy installed) are skipped.
 */
function getScopedDedupeTarget(request, dedupes, integrations = OPTIONAL_NATIVE_INTEGRATIONS) {
  const { moduleName, originModulePath, environment } = request;
  const importer = originModulePath ? packageOfModulePath(originModulePath) : null;
  if (!importer) return null;

  const entry = dedupes.find(
    ({ packageName, packagePath, importers, clientOnly }) =>
      packagePath &&
      importers.includes(importer) &&
      !(clientOnly && isServerEnvironment(environment)) &&
      matchesPackage(moduleName, packageName)
  );
  if (!entry) return null;
  if (
    entry.withIntegration &&
    getOmittedIntegrationsForBundle(request, integrations).some(
      (integration) => integration.name === entry.withIntegration
    )
  ) {
    return null;
  }
  return entry.packagePath + moduleName.slice(entry.packageName.length);
}

// ---------------------------------------------------------------------------
// Server-only modules
// ---------------------------------------------------------------------------

/**
 * Modules only a server bundle (node / react-server environment) may contain.
 *
 * A web loader runs on the server, but its module stays in the client graph:
 * Expo's loader plugin removes the route's `loader` export from client
 * bundles, not the route's import of the module that defines it, and Metro
 * resolves that module's `import()` targets before tree shaking. The import
 * of `server/ops/loader.ts` (an operation run in-process: the runtime,
 * Drizzle, postgres.js and the auth verifiers behind it) would then pull the
 * whole server graph into web, iOS and Android bundles, where it cannot
 * resolve (`net`, `tls`, `@clerk/backend`). Outside a server bundle it is the
 * empty module; the loader bundle (`environment: "node"`) resolves it, in
 * development and export alike. Keyed on the module, so every loader built on
 * `loadOperation` is covered.
 */
const SERVER_ONLY_MODULES = ["server/ops/loader.ts"];

function isServerOnlyModule({ filePath, environment, projectRoots, modules = SERVER_ONLY_MODULES }) {
  if (isServerEnvironment(environment) || !filePath) return false;
  const paths = toProjectPaths(projectRoots, filePath);
  return modules.some((module) => paths.has(module));
}

// ---------------------------------------------------------------------------
// i18next on web
// ---------------------------------------------------------------------------

/**
 * The small i18next and react-i18next, in every web bundle: dev and production so
 * they behave alike, server and client so the HTML matches hydration. Native and Jest
 * keep the real packages. To go back to them on web, make this return null.
 */
const WEB_I18N_MODULES = {
  i18next: "client/features/i18n/lite/i18next.ts",
  "react-i18next": "client/features/i18n/lite/reactI18next.ts",
};

function getWebI18nModule({ moduleName, platform }) {
  if (platform !== "web" || !Object.hasOwn(WEB_I18N_MODULES, moduleName)) return null;
  return WEB_I18N_MODULES[moduleName];
}

module.exports = {
  OPTIONAL_NATIVE_INTEGRATIONS,
  SCOPED_DEDUPES,
  SERVER_ONLY_MODULES,
  describeOmittedIntegration,
  getOmittedIntegrations,
  getOmittedIntegrationFor,
  getOmittedIntegrationsForBundle,
  getScopedDedupeTarget,
  isRouteFileForOtherPlatform,
  isServerOnlyModule,
  isUnusedRouteFile,
  getWebI18nModule,
  WEB_I18N_MODULES,
};
