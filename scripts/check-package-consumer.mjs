#!/usr/bin/env node
/**
 * Consumer smoke test for a workspace package.
 *
 * The skeleton is identical for every package: build, `bun pm pack`, install the
 * tarball into throwaway fixtures, assert the packed export map actually points
 * at shipped files, then type-check and import the public surface the way a real
 * consumer would. Only the fixture contents and the post-install steps differ,
 * so those live in the `PACKAGES` table below.
 *
 * `--tarball <path>` skips the build and pack and tests that tarball instead:
 * the release flow packs once and passes the tarball here, so the file the smoke
 * approved is the file `npm publish` uploads.
 *
 * Usage:
 *   node scripts/check-package-consumer.mjs <analytics|email|lint|media|metro|ops|platform|purchases|ui> [--tarball <path>]
 */
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { bundledPackages, findDuplicatePackages, readSourceMapSources } from "./lib/bundleSingletons.mjs";
import { bunInstallWithRetry } from "./lib/bunInstallWithRetry.mjs";
import {
  assertFileExists,
  createPackager,
  dependencyVersion,
  json,
  readJson,
  run,
  writeFiles,
} from "./lib/packageConsumer.mjs";

// The lint plugin's manifest schema: the tarball must carry the version the
// plugin writes today (`packages/lint/lib/manifest.js`, CommonJS), read from the
// source tree rather than repeated here, so a schema bump cannot fail the smoke.
const { MANIFEST_SCHEMA_VERSION } = createRequire(import.meta.url)("../packages/lint/lib/manifest.js");

/**
 * A `run` step, with `expectStdout` when what the command printed is the check —
 * `--doctor` exits 0 whether it read a manifest or a source tree, so the line it
 * printed is the only proof of which. `expectStatus` (default 0) is the exit
 * status the step must end with, and `expectStderr` what it must print there:
 * a check that is meant to fail is proven by failing the right way.
 */
function runStep(step, cwd) {
  const expectStatus = step.expectStatus ?? 0;
  if (!step.expectStdout && !step.expectStderr && expectStatus === 0) {
    run(step.command, step.args, { cwd });
    return;
  }

  const result = spawnSync(step.command, step.args, { cwd, encoding: "utf8" });
  process.stdout.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");

  if (result.status !== expectStatus) {
    throw new Error(`${step.command} ${step.args.join(" ")} ended with status ${result.status}, expected ${expectStatus}`);
  }
  for (const [stream, expected] of [["stdout", step.expectStdout], ["stderr", step.expectStderr]]) {
    if (expected && !(result[stream] ?? "").includes(expected)) {
      throw new Error(`${step.command} ${step.args.join(" ")} never printed ${JSON.stringify(expected)} to ${stream}`);
    }
  }
}

/**
 * The repo-only export condition that points at `src`. Consumers never set it,
 * and `src` is not in the tarball, so its targets are not a consumer surface.
 */
const SOURCE_CONDITION = "@mrmeg/source";

function resolveExportTargets(exportValue, wildcardReplacement = "") {
  if (typeof exportValue === "string") {
    return [exportValue.replace("*", wildcardReplacement)];
  }

  return Object.entries(exportValue)
    .filter(([condition, target]) => condition !== SOURCE_CONDITION && typeof target === "string")
    .map(([, target]) => target.replace("*", wildcardReplacement));
}

/**
 * The app every UI export bundles (iOS, Android, web). `AlertDialog` is here for
 * web: it is the Radix-backed component the duplicate-module crash hit, so the
 * web bundle has to carry the Radix graph the singleton check inspects. The
 * deep imports are the subpaths consumer apps import directly.
 */
const UI_APP_TSX = [
  "import { View } from \"react-native\";",
  "import { Icon, registerIcons } from \"@mrmeg/expo-ui/components/Icon\";",
  "import { appIcons } from \"./client/icons.generated\";",
  "import { colors } from \"@mrmeg/expo-ui/constants\";",
  "import { colors as leafColors } from \"@mrmeg/expo-ui/constants/colors\";",
  "import { spacing } from \"@mrmeg/expo-ui/constants/spacing\";",
  "import { useResources, useTheme } from \"@mrmeg/expo-ui/hooks\";",
  "import { useTheme as useThemeLeaf } from \"@mrmeg/expo-ui/hooks/useTheme\";",
  "import { Button } from \"@mrmeg/expo-ui/components/Button\";",
  "import {",
  "  AlertDialog,",
  "  AlertDialogAction,",
  "  AlertDialogCancel,",
  "  AlertDialogContent,",
  "  AlertDialogDescription,",
  "  AlertDialogTitle,",
  "  AlertDialogTrigger,",
  "} from \"@mrmeg/expo-ui/components/Dialog\";",
  "import { dismissKeyboard } from \"@mrmeg/expo-ui/components/keyboardDismiss\";",
  "import { UIProvider } from \"@mrmeg/expo-ui/components/UIProvider\";",
  "import { StyledText } from \"@mrmeg/expo-ui/components/StyledText\";",
  "",
  "// `expo-ui-icons` wrote ./client/icons.generated.ts from client/icons.json.",
  "registerIcons(appIcons);",
  "",
  "export default function App() {",
  "  const { theme } = useTheme();",
  "  const { scheme } = useThemeLeaf();",
  "  const { loaded } = useResources();",
  "",
  "  return (",
  "    <UIProvider>",
  "      <View style={{ flex: 1, backgroundColor: colors.light.colors.background, padding: spacing.lg }}>",
  "        <StyledText text={`${loaded}-${theme.colors.background}-${leafColors[scheme].colors.background}`} />",
  "        <Button text=\"Smoke\" onPress={dismissKeyboard} />",
  "        <Icon name=\"archive\" color=\"accent\" />",
  "        <AlertDialog>",
  "          <AlertDialogTrigger asChild>",
  "            <Button text=\"Delete project\" />",
  "          </AlertDialogTrigger>",
  "          <AlertDialogContent>",
  "            <AlertDialogTitle>Delete project?</AlertDialogTitle>",
  "            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>",
  "            <AlertDialogCancel asChild>",
  "              <Button text=\"Cancel\" />",
  "            </AlertDialogCancel>",
  "            <AlertDialogAction asChild>",
  "              <Button text=\"Delete\" />",
  "            </AlertDialogAction>",
  "          </AlertDialogContent>",
  "        </AlertDialog>",
  "      </View>",
  "    </UIProvider>",
  "  );",
  "}",
  "",
].join("\n");

const UI_INDEX_TSX = [
  "import { Button as RootButton, colors as rootColors, useTheme as useRootTheme } from \"@mrmeg/expo-ui\";",
  "import { Button as ComponentButton, StyledText, UIProvider } from \"@mrmeg/expo-ui/components\";",
  "import { Button } from \"@mrmeg/expo-ui/components/Button\";",
  "import { Notification } from \"@mrmeg/expo-ui/components/Notification\";",
  "import { StyledText as StyledTextDirect } from \"@mrmeg/expo-ui/components/StyledText\";",
  "import { spacing, colors, typography } from \"@mrmeg/expo-ui/constants\";",
  "import { colors as leafColors } from \"@mrmeg/expo-ui/constants/colors\";",
  "import { useTheme, useResources } from \"@mrmeg/expo-ui/hooks\";",
  "import { useTheme as useThemeLeaf } from \"@mrmeg/expo-ui/hooks/useTheme\";",
  "import { globalUIStore, useThemeStore } from \"@mrmeg/expo-ui/state\";",
  "import { globalUIStore as directGlobalUIStore } from \"@mrmeg/expo-ui/state/globalUIStore\";",
  "import { configureExpoUiI18n, hapticLight } from \"@mrmeg/expo-ui/lib\";",
  "",
  "const publicSurface = {",
  "  RootButton,",
  "  ComponentButton,",
  "  StyledText,",
  "  UIProvider,",
  "  StyledTextDirect,",
  "  Notification,",
  "  rootColors,",
  "  useRootTheme,",
  "  typography,",
  "  leafColors,",
  "  useThemeLeaf,",
  "  globalUIStore,",
  "  directGlobalUIStore,",
  "  useThemeStore,",
  "  configureExpoUiI18n,",
  "  hapticLight,",
  "};",
  "",
  "export function Smoke() {",
  "  const { theme } = useTheme();",
  "  const resources = useResources();",
  "  void publicSurface;",
  "  return <Button text={`${spacing.md}-${colors.light.colors.background}-${theme.colors.background}-${resources.loaded}`} />;",
  "}",
  "",
].join("\n");

/**
 * Plain-Node imports of the UI subpaths that do not reach `react-native` (which
 * is Flow source and needs a bundler): each one proves its export-map entry
 * resolves in Node and that the shipped ESM loads and works. Everything that
 * does reach `react-native` is covered by the Expo exports instead.
 */
const UI_RUNTIME_CHECK_MJS = [
  "import assert from \"node:assert/strict\";",
  "",
  "const runtimeSafeEntrypoints = [",
  "  {",
  "    specifier: \"@mrmeg/expo-ui/constants/spacing\",",
  "    validate: ({ spacing, space }) => {",
  "      assert.equal(typeof spacing.md, \"number\");",
  "      assert.equal(space(2), spacing.base * 2);",
  "    },",
  "  },",
  "  {",
  "    specifier: \"@mrmeg/expo-ui/constants/motion\",",
  "    validate: ({ durations }) => {",
  "      assert.ok(durations.fast < durations.normal && durations.normal < durations.slow);",
  "    },",
  "  },",
  "  {",
  "    specifier: \"@mrmeg/expo-ui/components/keyboardFocusRegistry\",",
  "    validate: (registry) => {",
  "      let blurred = false;",
  "      registry.setKeyboardFocusedInput(\"smoke\", () => {",
  "        blurred = true;",
  "      });",
  "      assert.equal(registry.hasKeyboardFocusedInput(), true);",
  "      assert.equal(registry.dismissKeyboardFocusedInput(), true);",
  "      assert.equal(blurred, true);",
  "      assert.equal(registry.hasKeyboardFocusedInput(), false);",
  "    },",
  "  },",
  "  {",
  "    // Two subpaths over one zustand store: a deep import must not load a second copy.",
  "    specifier: \"@mrmeg/expo-ui/state/notify\",",
  "    validate: async ({ notify }) => {",
  "      const { globalUIStore } = await import(\"@mrmeg/expo-ui/state/globalUIStore\");",
  "      notify.success(\"Saved\");",
  "      const { alert } = globalUIStore.getState();",
  "      assert.equal(alert?.type, \"success\");",
  "      assert.equal(alert?.title, \"Saved\");",
  "      notify.hide();",
  "      assert.equal(globalUIStore.getState().alert, null);",
  "    },",
  "  },",
  "  {",
  "    specifier: \"@mrmeg/expo-ui/state/SsrViewportContext\",",
  "    validate: ({ SsrViewportContext }) => {",
  "      assert.ok(SsrViewportContext?.Provider, \"SsrViewportContext is not a React context\");",
  "    },",
  "  },",
  "  {",
  "    specifier: \"@mrmeg/expo-ui/lib/floatingOverlays\",",
  "    validate: ({ closeFloatingOverlays }) => {",
  "      assert.equal(closeFloatingOverlays({ dialogs: true }), undefined);",
  "    },",
  "  },",
  "];",
  "",
  "for (const entrypoint of runtimeSafeEntrypoints) {",
  "  try {",
  "    await entrypoint.validate(await import(entrypoint.specifier));",
  "  } catch (error) {",
  "    console.error(`Runtime check failed for ${entrypoint.specifier}`);",
  "    throw error;",
  "  }",
  "}",
  "console.log(`runtime-check: ${runtimeSafeEntrypoints.length} UI entrypoints load and work in Node`);",
  "",
].join("\n");

const MEDIA_INDEX_TSX = [
  "import { createMediaConfig, mediaTypeForKey } from '@mrmeg/expo-media';",
  "import { createMediaClient } from '@mrmeg/expo-media/client';",
  "import { createMediaQueryHooks } from '@mrmeg/expo-media/react-query';",
  "import { compressImage } from '@mrmeg/expo-media/processing/image-compression';",
  "import { resolveCompressionConfig } from '@mrmeg/expo-media/processing/image-compression/config';",
  "import { FFMPEG_WORKER_URL, needsConversion } from '@mrmeg/expo-media/processing/video-conversion';",
  "import { extractVideoThumbnail } from '@mrmeg/expo-media/processing/video-thumbnails';",
  "import { pickMedia, useMediaPicker, type PickedMediaAsset } from '@mrmeg/expo-media/picker';",
  "import { useUploadQueue, type UploadQueueItem } from '@mrmeg/expo-media/upload-queue';",
  "import { createMediaHandlers } from '@mrmeg/expo-media/server';",
  "import {",
  "  createKvTokenAuthorizer,",
  "  createMediaWorker,",
  "  type MediaTokenStore,",
  "} from '@mrmeg/expo-media/worker';",
  "",
  "const config = createMediaConfig({",
  "  buckets: {",
  "    publicImages: {",
  "      provider: 'r2',",
  "      bucket: 'bucket',",
  "      endpoint: 'https://r2.example',",
  "      region: 'auto',",
  "      credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },",
  "    },",
  "  },",
  "  mediaTypes: {",
  "    avatars: {",
  "      bucket: 'publicImages',",
  "      prefix: 'users/avatars',",
  "      allowedContentTypes: ['image/jpeg'],",
  "      maxBytes: 1024,",
  "    },",
  "  },",
  "});",
  "",
  "const client = createMediaClient({",
  "  fetcher: async () => new Response(JSON.stringify({ items: [], totalCount: 0 }), { status: 200 }),",
  "});",
  "const hooks = createMediaQueryHooks({ client });",
  "const handlers = createMediaHandlers({ config, authorize: async () => ({ userId: 'u1' }) });",
  "",
  "interface MediaWorkerEnv {",
  "  MEDIA_AUTH: MediaTokenStore;",
  "}",
  "",
  "const mediaWorker = createMediaWorker<MediaWorkerEnv>({",
  "  createOptions: (env) => ({",
  "    config,",
  "    authorize: createKvTokenAuthorizer(env.MEDIA_AUTH),",
  "  }),",
  "});",
  "",
  "void hooks;",
  "void handlers;",
  "void mediaWorker;",
  "void compressImage;",
  "void extractVideoThumbnail;",
  "void FFMPEG_WORKER_URL;",
  "void needsConversion('video/webm');",
  "void pickMedia;",
  "void useMediaPicker;",
  "void useUploadQueue;",
  "export type { PickedMediaAsset, UploadQueueItem };",
  "void resolveCompressionConfig('gallery');",
  "void mediaTypeForKey(config, 'users/avatars/a.jpg');",
  "",
].join("\n");

const PURCHASES_INDEX_TSX = [
  "import AsyncStorage from '@react-native-async-storage/async-storage';",
  "import { View } from 'react-native';",
  "import {",
  "  createEntitlementStore,",
  "  createPurchases,",
  "  PaywallGate,",
  "  PurchasesProvider,",
  "  resolveEntitlement,",
  "  useEntitlement,",
  "  useRequireEntitlement,",
  "  type CustomerState,",
  "  type PaywallOutcome,",
  "} from '@mrmeg/expo-purchases';",
  "import {",
  "  buildLedgerRows,",
  "  createWebhookHandler,",
  "  isAuthorizedWebhook,",
  "  parseRevenueCatWebhook,",
  "  reduceEntitlement,",
  "  type LedgerRow,",
  "  type RevenueCatWebhookEvent,",
  "} from '@mrmeg/expo-purchases/server';",
  "",
  "const purchases = createPurchases({",
  "  entitlement: 'pro',",
  "  offering: 'default',",
  "  iosKey: 'appl_test',",
  "  androidKey: 'goog_test',",
  "  onError: () => {},",
  "});",
  "const store = createEntitlementStore({ storage: AsyncStorage });",
  "",
  "const handler = createWebhookHandler({",
  "  secret: 'secret',",
  "  entitlement: 'pro',",
  "  onEvent: async (event: RevenueCatWebhookEvent) => {",
  "    const rows: LedgerRow[] = buildLedgerRows(event, { userId: event.appUserId });",
  "    const reduction = reduceEntitlement({ until: null, productId: null, updatedAt: null }, event, { entitlement: 'pro' });",
  "    return { rows: rows.length, applied: reduction.action === 'set' };",
  "  },",
  "});",
  "",
  "function Gated() {",
  "  const { isEntitled, presentPaywall } = useEntitlement();",
  "  const requireExport = useRequireEntitlement('export');",
  "  const outcome: Promise<PaywallOutcome> = presentPaywall();",
  "  void outcome; void requireExport(); void isEntitled;",
  "  return (",
  "    <PaywallGate feature=\"export\" fallback={<View />}>",
  "      <View />",
  "    </PaywallGate>",
  "  );",
  "}",
  "",
  "export default function App() {",
  "  return (",
  "    <PurchasesProvider client={purchases} store={store} userId=\"user-1\" serverUntil={null} onBlocked={() => {}}>",
  "      <Gated />",
  "    </PurchasesProvider>",
  "  );",
  "}",
  "",
  "const customer: CustomerState | null = null;",
  "void resolveEntitlement({ customer, serverUntil: null, snapshot: null, devOverride: false });",
  "void handler; void isAuthorizedWebhook; void parseRevenueCatWebhook;",
  "",
].join("\n");

const LINT_FIXTURE_TSX = [
  "import { Text } from \"react-native\";",
  "import { Slider } from \"@expo/ui/community/slider\";",
  "import { Home } from \"lucide-react-native\";",
  "import { Button } from \"@mrmeg/expo-ui\";",
  "import { Icon } from \"@mrmeg/expo-ui/components/Icon\";",
  "",
  "export default function Fixture() {",
  "  return (",
  "    <>",
  "      <Button style={{ backgroundColor: \"#f00\", padding: 13, fontSize: 13 }} />",
  "      <Icon name=\"home\" />",
  "    </>",
  "  );",
  "}",
  "",
].join("\n");

const LINT_ESLINT_CONFIG_MJS = [
  "import parser from \"@typescript-eslint/parser\";",
  "import expoUi from \"@mrmeg/eslint-plugin-expo-ui\";",
  "",
  "export default [",
  "  {",
  "    // `app/**` is here for `--doctor`, whose smoke fixture claims to live at",
  "    // app/__expo_ui_doctor__.tsx: a src-only glob would leave it unconfigured.",
  "    files: [\"src/**/*.tsx\", \"app/**/*.tsx\"],",
  "    ...expoUi.configs.recommended,",
  "    languageOptions: {",
  "      parser,",
  "      parserOptions: { ecmaFeatures: { jsx: true } },",
  "    },",
  "    settings: {",
  "      ...expoUi.configs.recommended.settings,",
  "      // No design-system sources in a consumer: the rules must fall through to",
  "      // the manifest the installed @mrmeg/expo-ui ships.",
  "      \"expo-ui\": { uiSourceDir: \"/nonexistent/dir\" },",
  "    },",
  "  },",
  "];",
  "",
].join("\n");

const LINT_RUNTIME_CJS = [
  "const assert = require(\"node:assert/strict\");",
  "const { ESLint } = require(\"eslint\");",
  "",
  "const plugin = require(\"@mrmeg/eslint-plugin-expo-ui\");",
  "",
  "// The counts the six rules report on src/fixture.tsx: a raw color, an",
  "// off-scale padding, three restyles of Button, two raw primitives, a raw",
  "// font size, and an icon library import plus an alias icon name.",
  "const EXPECTED = {",
  "  \"expo-ui/no-raw-colors\": 1,",
  "  \"expo-ui/no-arbitrary-values\": 1,",
  "  \"expo-ui/no-restyle\": 3,",
  "  \"expo-ui/no-raw-primitives\": 2,",
  "  \"expo-ui/no-raw-typography\": 1,",
  "  \"expo-ui/icon-source\": 2,",
  "};",
  "",
  "async function main() {",
  "  assert.deepEqual(Object.keys(plugin.rules).sort(), [",
  "    \"icon-source\",",
  "    \"no-arbitrary-values\",",
  "    \"no-raw-colors\",",
  "    \"no-raw-primitives\",",
  "    \"no-raw-typography\",",
  "    \"no-restyle\",",
  "  ]);",
  "",
  "  const eslint = new ESLint({ cwd: __dirname, cache: false });",
  "  const [result] = await eslint.lintFiles([\"src/fixture.tsx\"]);",
  "  const counts = {};",
  "  for (const rule of Object.keys(EXPECTED)) counts[rule] = 0;",
  "  for (const message of result.messages) {",
  "    if (message.ruleId in counts) counts[message.ruleId] += 1;",
  "    else throw new Error(`Unexpected ${message.ruleId} message: ${message.message}`);",
  "  }",
  "  assert.deepEqual(counts, EXPECTED, `Unexpected rule counts: ${JSON.stringify(counts)}`);",
  "",
  "  // The messages must name the installed package, not this repo's source tree:",
  "  // that is the manifest label doing its job.",
  "  const labelled = result.messages.filter((message) =>",
  "    message.message.includes(\"`@mrmeg/expo-ui/components/Button.tsx`\"),",
  "  );",
  "  assert.ok(",
  "    labelled.length > 0,",
  "    `No message named @mrmeg/expo-ui/components/Button.tsx: ${JSON.stringify(",
  "      result.messages.map((message) => message.message),",
  "      null,",
  "      2,",
  "    )}`,",
  "  );",
  "",
  "  // The packed manifest carries Lucide's alias table, so the import resolves",
  "  // `Home` to `house`, and a consumer is sent to its own `expo-ui-icons` bin.",
  "  const registers = result.messages.filter((message) =>",
  "    message.message.includes(\"bunx expo-ui-icons add house\"),",
  "  );",
  "  assert.ok(",
  "    registers.length > 0,",
  "    `No message said \"bunx expo-ui-icons add house\": ${JSON.stringify(",
  "      result.messages.map((message) => message.message),",
  "      null,",
  "      2,",
  "    )}`,",
  "  );",
  "  console.log(`lint consumer: rules reported ${result.messages.length} messages, manifest-labelled`);",
  "}",
  "",
  "main().catch((error) => {",
  "  console.error(error);",
  "  process.exit(1);",
  "});",
  "",
].join("\n");

const METRO_TYPES_TS = [
  "import {",
  "  withBundleOptimizations,",
  "  isZodLocaleBarrelImport,",
  "  isServerEnvironment,",
  "  packageOfModulePath,",
  "  TREE_SHAKING_ENV,",
  "  type BundleOptimizationOptions,",
  "  type MetroResolveRequest,",
  "} from \"@mrmeg/expo-metro\";",
  "import { checkExport, type ExportChecks } from \"@mrmeg/expo-metro/export-check\";",
  "",
  "// A config shaped like Expo's MetroConfig: the wrapper must hand back its own type.",
  "interface AppConfig {",
  "  projectRoot: string;",
  "  resolver: { sourceExts: string[]; resolveRequest?: MetroResolveRequest };",
  "}",
  "const config: AppConfig = { projectRoot: \"/app\", resolver: { sourceExts: [\"ts\"] } };",
  "const options: BundleOptimizationOptions = { treeShaking: false, zodLocaleStub: true };",
  "",
  "const wrapped: AppConfig = withBundleOptimizations(config, options);",
  "const root: string = wrapped.projectRoot;",
  "const barrel: boolean = isZodLocaleBarrelImport({",
  "  moduleName: \"../locales/index.js\",",
  "  originModulePath: \"/app/node_modules/zod/v4/core/index.js\",",
  "  environment: \"node\",",
  "});",
  "const server: boolean = isServerEnvironment(undefined);",
  "const owner: string | null = packageOfModulePath(\"/app/node_modules/zod/index.js\");",
  "const flags: readonly string[] = TREE_SHAKING_ENV;",
  "",
  "// @ts-expect-error unknown options are rejected at compile time too",
  "withBundleOptimizations(config, { treeShake: true });",
  "",
  "const checks: ExportChecks = { web: [{ name: \"Polyfill\", marker: \"unknown locale\" }] };",
  "const kept = (): boolean => checkExport({ exportDir: \"dist\", checks, platforms: [\"web\"] }).ok;",
  "",
  "export { root, barrel, server, owner, flags, kept };",
  "",
].join("\n");

// Runs in a child `node` per case, because the env flags are read and written at
// call time and each case needs its own starting environment.
const METRO_RUNTIME_CJS = [
  "const assert = require(\"node:assert/strict\");",
  "const { spawnSync } = require(\"node:child_process\");",
  "const fs = require(\"node:fs\");",
  "const path = require(\"node:path\");",
  "",
  "const FLAGS = [\"EXPO_UNSTABLE_TREE_SHAKING\", \"EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH\"];",
  "",
  "// Load the installed package in a clean process with `env`, run `body`, print JSON.",
  "function inChild(env, body) {",
  "  const script = `const m = require(\"@mrmeg/expo-metro\"); ${body}`;",
  "  const clean = { ...process.env };",
  "  for (const name of FLAGS) delete clean[name];",
  "  const result = spawnSync(process.execPath, [\"-e\", script], {",
  "    cwd: __dirname,",
  "    encoding: \"utf8\",",
  "    env: { ...clean, ...env },",
  "  });",
  "  assert.equal(result.status, 0, result.stderr);",
  "  return JSON.parse(result.stdout);",
  "}",
  "",
  "const flagsOf = `JSON.stringify(${JSON.stringify(FLAGS)}.map((n) => process.env[n]))`;",
  "",
  "// Defaults turn both flags on.",
  "assert.deepEqual(inChild({}, `m.withBundleOptimizations({}); console.log(${flagsOf})`), [\"1\", \"1\"]);",
  "// A 0 in the environment is an opt-out.",
  "assert.deepEqual(",
  "  inChild(",
  "    { EXPO_UNSTABLE_TREE_SHAKING: \"0\", EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH: \"0\" },",
  "    `m.withBundleOptimizations({}); console.log(${flagsOf})`,",
  "  ),",
  "  [\"0\", \"0\"],",
  ");",
  "// treeShaking: false leaves both unset.",
  "assert.deepEqual(",
  "  inChild({}, `m.withBundleOptimizations({}, { treeShaking: false }); console.log(${flagsOf})`),",
  "  [null, null],",
  ");",
  "",
  "// The resolver: the zod barrel is empty in client bundles, everything else is delegated.",
  "const resolver = inChild(",
  "  {},",
  "  `",
  "  const calls = [];",
  "  const upstream = (_c, name) => { calls.push('upstream:' + name); return { type: 'sourceFile', filePath: name }; };",
  "  const config = m.withBundleOptimizations({ extra: 1, resolver: { resolveRequest: upstream, sourceExts: ['ts'] } });",
  "  const zod = '/app/node_modules/zod/v4/core/index.js';",
  "  const ctx = (origin, environment) => ({ originModulePath: origin, customResolverOptions: environment ? { environment } : {}, resolveRequest: () => { throw new Error('context fallback used'); } });",
  "  const run = (name, origin, environment) => config.resolver.resolveRequest(ctx(origin, environment), name, 'ios');",
  "  console.log(JSON.stringify({",
  "    client: run('../locales/index.js', zod),",
  "    server: run('../locales/index.js', zod, 'node'),",
  "    english: run('../locales/en.js', zod),",
  "    app: run('../locales/index.js', '/app/client/x.ts'),",
  "    extra: config.extra,",
  "    sourceExts: config.resolver.sourceExts,",
  "    calls,",
  "  }));",
  "  `,",
  ");",
  "assert.deepEqual(resolver.client, { type: \"empty\" });",
  "assert.deepEqual(resolver.server, { type: \"sourceFile\", filePath: \"../locales/index.js\" });",
  "assert.deepEqual(resolver.english, { type: \"sourceFile\", filePath: \"../locales/en.js\" });",
  "assert.deepEqual(resolver.app, { type: \"sourceFile\", filePath: \"../locales/index.js\" });",
  "assert.equal(resolver.extra, 1);",
  "assert.deepEqual(resolver.sourceExts, [\"ts\"]);",
  "assert.deepEqual(resolver.calls, [\"upstream:../locales/index.js\", \"upstream:../locales/en.js\", \"upstream:../locales/index.js\"]);",
  "",
  "// No runtime dependencies, no required modules: it must load in a bare Node project.",
  "const root = path.join(__dirname, \"node_modules\", \"@mrmeg\", \"expo-metro\");",
  "const manifest = JSON.parse(fs.readFileSync(path.join(root, \"package.json\"), \"utf8\"));",
  "assert.equal(manifest.dependencies, undefined);",
  "assert.doesNotMatch(fs.readFileSync(path.join(root, \"index.js\"), \"utf8\"), /\\brequire\\(/);",
  "",
  "// The installed bin: passes on an export that kept the code, fails on one that dropped it.",
  "const bundles = path.join(__dirname, \"dist\", \"client\", \"_expo\", \"static\", \"js\", \"web\");",
  "fs.mkdirSync(bundles, { recursive: true });",
  "fs.writeFileSync(path.join(__dirname, \"export-checks.json\"), JSON.stringify({ web: [{ name: \"Polyfill\", marker: \"unknown locale\" }] }));",
  "for (const [bundle, status] of [[\"throw Error('unknown locale')\", 0], [\"void 0\", 1]]) {",
  "  fs.writeFileSync(path.join(bundles, \"entry.js\"), bundle);",
  "  const result = spawnSync(path.join(__dirname, \"node_modules\", \".bin\", \"expo-export-check\"), [], { cwd: __dirname, encoding: \"utf8\" });",
  "  assert.equal(result.status, status, `${result.error ?? \"\"}${result.stdout}${result.stderr}`);",
  "}",
  "console.log(\"metro consumer: flags, resolver, export check, and package shape verified\");",
  "",
].join("\n");

/**
 * Plain-Node checks of every analytics entry point from the packed tarball, with
 * no peers and no database. `./native` reaches `react-native` (Flow source that
 * needs a bundler), so it is checked by resolution only, as the UI runtime check
 * does for its React Native subpaths; the typed fixture compiles against it.
 */
const ANALYTICS_RUNTIME_MJS = [
  "import assert from 'node:assert/strict';",
  "import { statSync } from 'node:fs';",
  "import { fileURLToPath } from 'node:url';",
  "",
  "const root = await import('@mrmeg/expo-analytics');",
  "const web = await import('@mrmeg/expo-analytics/web');",
  "const metrics = await import('@mrmeg/expo-analytics/metrics');",
  "const server = await import('@mrmeg/expo-analytics/server');",
  "",
  "// `.`: the core tracker batches into one POST through an injected transport.",
  "const sent = [];",
  "const tracker = root.createTracker({",
  "  endpoint: 'https://example.com/analytics/e',",
  "  platform: 'web',",
  "  transport: async (request) => {",
  "    sent.push(JSON.parse(request.body));",
  "    return { status: 200 };",
  "  },",
  "});",
  "tracker.track('signup_completed', { plan: 'pro' });",
  "await tracker.flush();",
  "await tracker.shutdown();",
  "assert.equal(sent.length, 1);",
  "assert.equal(sent[0].events[0].name, 'signup_completed');",
  "assert.equal(sent[0].context.platform, 'web');",
  "assert.ok(root.EVENT_NAME_PATTERN.test('signup_completed'));",
  "",
  "// `./web`: outside a browser the tracker is inert, and importing it touched nothing.",
  "const inert = web.createWebTracker({ endpoint: 'https://example.com/analytics/e' });",
  "inert.track('page_ready');",
  "await inert.flush();",
  "assert.equal(typeof inert.destroy, 'function');",
  "",
  "// `./native`: resolves to a shipped file (loading it needs react-native and a bundler).",
  "const nativeEntry = fileURLToPath(import.meta.resolve('@mrmeg/expo-analytics/native'));",
  "assert.ok(nativeEntry.endsWith('/dist/native/index.js'), nativeEntry);",
  "assert.ok(statSync(nativeEntry).isFile());",
  "",
  "// `./metrics`: pure functions.",
  "const range = metrics.resolveDateRange({ from: '2026-01-01', to: '2026-01-31' }, '2026-02-15');",
  "assert.deepEqual(range, { ok: true, range: { from: '2026-01-01', to: '2026-01-31' } });",
  "assert.equal(metrics.toCsv([{ a: 1, b: '=x' }], ['a', 'b']), `${metrics.CSV_BOM}a,b\\r\\n1,'=x\\r\\n`);",
  "assert.equal(metrics.rateCell(1, 4).rate, 0.25);",
  "",
  "// `./server`: names and dispatch, against a client that fails if it is ever queried.",
  "assert.equal(server.resolveNames().t.events, '\"analytics_events\"');",
  "assert.equal(server.resolveNames({ schema: 'analytics' }).t.users, '\"analytics\".\"analytics_users\"');",
  "const noDatabase = {",
  "  query: async () => { throw new Error('the smoke must not reach a database'); },",
  "  transaction: async () => { throw new Error('the smoke must not reach a database'); },",
  "};",
  "const analytics = server.createAnalyticsServer({ sql: noDatabase, appId: 'smoke' });",
  "assert.equal(analytics.basePath, '/analytics');",
  "assert.equal(await analytics.handle(new Request('https://example.com/other')), null);",
  "assert.equal((await analytics.handle(new Request('https://example.com/analytics/nope'))).status, 404);",
  "assert.equal(typeof server.toNodeHandler(analytics), 'function');",
  "console.log('analytics consumer: ., ./web, ./native, ./metrics and ./server load and work in Node');",
  "",
].join("\n");

/** Type-level use of every entry point, including `./native` against the installed react-native. */
const ANALYTICS_INDEX_TS = [
  "import postgres from 'postgres';",
  "import { createTracker, type Tracker } from '@mrmeg/expo-analytics';",
  "import { createWebTracker } from '@mrmeg/expo-analytics/web';",
  "import { createNativeTracker, type KeyValueStorage } from '@mrmeg/expo-analytics/native';",
  "import { resolveDateRange, type ProductReport, type RateCell } from '@mrmeg/expo-analytics/metrics';",
  "import {",
  "  createAnalyticsServer,",
  "  fromPostgresJs,",
  "  toNodeHandler,",
  "  type AnalyticsServer,",
  "  type RevenueEventInput,",
  "} from '@mrmeg/expo-analytics/server';",
  "",
  "// Event maps and their props are type aliases: an interface has no index signature.",
  "type Events = {",
  "  signup_completed: { plan: string };",
  "  app_opened: undefined;",
  "};",
  "",
  "const storage: KeyValueStorage = {",
  "  getItem: async () => null,",
  "  setItem: async () => {},",
  "  removeItem: async () => {},",
  "};",
  "const native = createNativeTracker<Events>({ endpoint: 'https://example.com/analytics/e', storage });",
  "native.track('signup_completed', { plan: 'pro' });",
  "native.track('app_opened');",
  "// @ts-expect-error props are required for signup_completed",
  "native.track('signup_completed');",
  "// @ts-expect-error unknown event name",
  "native.track('signup_complete');",
  "",
  "const web = createWebTracker<Events>({ endpoint: '/analytics/e', persist: true });",
  "const core: Tracker<Events> = createTracker<Events>({ endpoint: 'https://example.com/analytics/e', platform: 'ios' });",
  "",
  "const server: AnalyticsServer = createAnalyticsServer({",
  "  sql: fromPostgresJs(postgres('postgres://localhost/app')),",
  "  appId: 'smoke',",
  "  resolveUserId: async () => null,",
  "  isAdmin: async () => false,",
  "});",
  "const middleware = toNodeHandler(server);",
  "const row: RevenueEventInput = {",
  "  userId: 'u1',",
  "  provider: 'stripe',",
  "  eventType: 'purchased',",
  "  providerEventId: 'evt_1',",
  "  amountCents: 999,",
  "  occurredAt: Date.now(),",
  "};",
  "",
  "const resolution = resolveDateRange(undefined, '2026-01-31');",
  "const cell: RateCell | null = null;",
  "const report: ProductReport | null = null;",
  "export { web, core, middleware, row, resolution, cell, report };",
  "",
].join("\n");

/**
 * Type-level use of every `@mrmeg/ops` entry point, checked under `bundler` and
 * `nodenext` resolution with no Node or Bun types: the portable entries must
 * not need them, and the server entries' declarations must not either.
 */
const OPS_CONSUMER_TS = [
  "/**",
  " * Typechecked against the packed `dist`, with no Node or Bun types in scope.",
  " * If a declaration import failed to resolve, these types would silently become",
  " * `any` and the expect-errors below would be unused, failing the check.",
  " */",
  "import * as z from \"zod\";",
  "",
  "import { appConfig, defineOperation, OpError, type AppConfig, type OutputOf } from \"@mrmeg/ops\";",
  "import { createOpsClient } from \"@mrmeg/ops/client\";",
  "import { createHttpHandler } from \"@mrmeg/ops/http\";",
  "import { createAssistantTools, listAssistantTools } from \"@mrmeg/ops/mcp\";",
  "import { invalidationKeys, opMutation, opQuery } from \"@mrmeg/ops/react-query\";",
  "import { fromBunSql, fromDrizzle, memoryRateLimiter, opsFor, type Flag, type OpsAdapter, type PruneResult } from \"@mrmeg/ops/server\";",
  "import { asCaller } from \"@mrmeg/ops/testing\";",
  "",
  "const getThing = defineOperation({",
  "  name: \"things.get\",",
  "  title: \"Get a thing\",",
  "  kind: \"read\",",
  "  openWorld: false,",
  "  access: \"user\",",
  "  input: z.object({ id: z.string() }),",
  "  output: z.object({ id: z.string() }),",
  "  errors: { gone: \"It is gone.\" },",
  "});",
  "const renameThing = defineOperation({",
  "  name: \"things.rename\",",
  "  title: \"Rename a thing\",",
  "  kind: \"update\",",
  "  openWorld: false,",
  "  access: { role: \"editor\" },",
  "  invalidates: [getThing],",
  "  offline: \"queue\",",
  "  rateLimit: { per: \"user\", limit: 10, windowSeconds: 60 },",
  "  input: z.object({ id: z.string(), title: z.string() }),",
  "  output: z.object({ id: z.string() }),",
  "});",
  "",
  "type Db = { tag: \"db\" };",
  "const { implement, createRuntime } = opsFor<Db, { subject: string }>();",
  "implement(getThing, async (input, ctx) => {",
  "  const tag: \"db\" = ctx.db.tag;",
  "  void tag;",
  "  const on: boolean = await ctx.flags.isOn(\"newThings\");",
  "  void on;",
  "  if (input.id === \"x\") throw ctx.refuse(\"gone\");",
  "  // @ts-expect-error undeclared refusal code (only fails if the types are real)",
  "  throw ctx.refuse(\"nope\");",
  "});",
  "// @ts-expect-error wrong output type (only fails if the types are real)",
  "implement(getThing, async () => ({ id: 1 }));",
  "const rename = implement(renameThing, async (input) => ({ id: input.id }));",
  "",
  "const adapter: OpsAdapter<Db> = {",
  "  transaction: async () => {",
  "    throw new Error(\"no database\");",
  "  },",
  "};",
  "const runtime = createRuntime({",
  "  adapter,",
  "  operations: [rename],",
  "  authorize: async (ctx, requirement) => ctx.identity.subject === \"editor\" && requirement.role === \"editor\",",
  "  instrument: (_span, run) => run(),",
  "  retention: { journalMs: 90 * 24 * 60 * 60 * 1000 },",
  "  outbox: { leaseMs: 30_000 },",
  "  rateLimiter: memoryRateLimiter({ maxKeys: 1_000 }),",
  "});",
  "runtime.start({ sweepEveryMs: 5_000 });",
  "const flag: Promise<Flag> = runtime.flags.set(\"newThings\", { mode: \"percent\", percent: 10 });",
  "void flag;",
  "void runtime.settings.set(\"minimum_app_version\", { ios: \"1.4.0\" });",
  "const pruned: Promise<PruneResult> = runtime.prune();",
  "void pruned;",
  "void runtime.stop();",
  "const handler: (request: Request) => Promise<Response> = createHttpHandler(runtime, {",
  "  resolveIdentity: async () => null,",
  "  clientIp: (request) => request.headers.get(\"x-forwarded-for\"),",
  "});",
  "void handler;",
  "void asCaller(runtime, null);",
  "void createAssistantTools(runtime);",
  "",
  "// The adapters take shapes, not drivers.",
  "type FakeTx = { execute(query: string): Promise<unknown[]> };",
  "const drizzleLike = { transaction: async <T>(fn: (tx: FakeTx) => Promise<T>) => fn({ execute: async () => [] }) };",
  "const sqlTag = Object.assign((strings: TemplateStringsArray, ...params: unknown[]) => strings.join(\"?\") + params.length, {",
  "  raw: (text: string) => text,",
  "  join: (chunks: string[]) => chunks.join(\"\"),",
  "});",
  "const viaDrizzle: OpsAdapter<FakeTx> = fromDrizzle(drizzleLike, { sql: sqlTag });",
  "void viaDrizzle;",
  "type FakeBunTx = { unsafe(query: string, values?: unknown[]): Promise<unknown[]> };",
  "const bunLike = { begin: async (_options: string, fn: (tx: FakeBunTx) => Promise<unknown>) => fn({ unsafe: async () => [] }) };",
  "const viaBun: OpsAdapter<FakeBunTx> = fromBunSql(bunLike);",
  "void viaBun;",
  "",
  "const client = createOpsClient({ baseUrl: \"http://x\", onUpdateRequired: () => {} });",
  "async function use() {",
  "  const out: OutputOf<typeof getThing> = await client.call(getThing, { id: \"1\" });",
  "  void out;",
  "  const config: AppConfig = await client.call(appConfig, {});",
  "  const minimum: string | null = config.minimumVersion;",
  "  void minimum;",
  "  const refused = await client.safeCall(getThing, { id: \"1\" });",
  "  if (refused.status === \"refused\" && refused.error.code === \"update_required\") return;",
  "  // @ts-expect-error input type is real",
  "  await client.call(getThing, { id: 2 });",
  "  const q = opQuery(client, getThing, { id: \"1\" });",
  "  const key: readonly [\"things.get\", { id: string }] = q.queryKey as readonly [\"things.get\", { id: string }];",
  "  void key;",
  "  const stale: readonly (readonly [string])[] = opMutation(client, renameThing).meta.invalidates;",
  "  void stale;",
  "  void invalidationKeys(renameThing);",
  "  void listAssistantTools([getThing]);",
  "  const e = new OpError(\"gone\");",
  "  const code: string = e.code;",
  "  void code;",
  "}",
  "void use;",
  "",
].join("\n");

/** Loads every `@mrmeg/ops` entry from the tarball and runs a little of each; run under Node and under Bun. */
const OPS_RUNTIME_MJS = [
  "// Loads every entry from the installed tarball (no source condition, no",
  "// workspace) and runs a little of each. Run under Node and under Bun.",
  "import assert from \"node:assert/strict\";",
  "",
  "import * as z from \"zod\";",
  "",
  "import * as root from \"@mrmeg/ops\";",
  "import * as client from \"@mrmeg/ops/client\";",
  "import * as http from \"@mrmeg/ops/http\";",
  "import * as mcp from \"@mrmeg/ops/mcp\";",
  "import * as reactQuery from \"@mrmeg/ops/react-query\";",
  "import * as server from \"@mrmeg/ops/server\";",
  "import * as testing from \"@mrmeg/ops/testing\";",
  "// ESLint is an optional peer this fixture does not install: the entry still loads.",
  "import * as eslint from \"@mrmeg/ops/eslint\";",
  "",
  "assert.match(String(import.meta.resolve(\"@mrmeg/ops/http\")), /node_modules\\/@mrmeg\\/ops\\/dist\\/http\\/index\\.js$/);",
  "assert.deepEqual(eslint.opsLint().map((config) => Object.keys(config.rules).length), [7]);",
  "",
  "const ping = root.defineOperation({",
  "  name: \"probe.ping\",",
  "  title: \"Ping\",",
  "  kind: \"read\",",
  "  openWorld: false,",
  "  access: \"public\",",
  "  input: z.object({}),",
  "  output: z.object({ ok: z.boolean() }),",
  "});",
  "const { implement, createRuntime } = server.opsFor();",
  "const quiet = { info() {}, warn() {}, error() {} };",
  "",
  "// A read over an adapter that runs no SQL: 200, with the output allowlisted.",
  "const noRows = { transaction: (_mode, fn) => fn({ db: null, query: async () => [] }) };",
  "const runtime = createRuntime({ adapter: noRows, operations: [implement(ping, async () => ({ ok: true, extra: 1 }))], logger: quiet });",
  "const handler = http.createHttpHandler(runtime, { resolveIdentity: async () => null });",
  "const answered = await handler(new Request(\"http://x/api/ops/probe.ping\"));",
  "assert.equal(answered.status, 200);",
  "assert.deepEqual(await answered.json(), { data: { ok: true }, journalId: null });",
  "const missing = await handler(new Request(\"http://x/api/ops/nope.nope\"));",
  "assert.equal(missing.status, 404);",
  "assert.equal((await missing.json()).error.code, \"not_found\");",
  "",
  "// An adapter that fails: an internal refusal that carries only a reference.",
  "const failing = {",
  "  transaction: async () => {",
  "    throw new Error(\"no database in this check\");",
  "  },",
  "};",
  "const broken = createRuntime({ adapter: failing, operations: [implement(ping, async () => ({ ok: true }))], logger: quiet });",
  "const failed = await http.createHttpHandler(broken, { resolveIdentity: async () => null })(new Request(\"http://x/api/ops/probe.ping\"));",
  "assert.equal(failed.status, 500);",
  "assert.match((await failed.json()).error.details.reference, /^[0-9a-f-]{36}$/);",
  "",
  "// The client over the handler, and the other entries.",
  "const api = client.createOpsClient({ baseUrl: \"http://x\", fetch: (url, init) => handler(new Request(url, init)) });",
  "assert.deepEqual(await api.call(ping, {}), { ok: true });",
  "assert.deepEqual(reactQuery.opQuery(api, ping, {}).queryKey, [\"probe.ping\", {}]);",
  "assert.deepEqual(reactQuery.invalidationKeys(ping), []);",
  "assert.deepEqual(mcp.listAssistantTools([ping]), []);",
  "assert.equal(runtime.get(\"app.config\"), root.appConfig);",
  "assert.deepEqual(await api.call(root.appConfig, {}), { flags: {}, minimumVersion: null, updateUrl: null });",
  "assert.deepEqual(root.BUILTIN_REFUSALS.update_required.status, 426);",
  "assert.equal(typeof server.fromDrizzle, \"function\");",
  "assert.equal(typeof server.fromBunSql, \"function\");",
  "assert.equal(typeof testing.asCaller, \"function\");",
  "const where = typeof Bun === \"undefined\" ? \"node \" + process.version : \"bun \" + Bun.version;",
  "console.log(\"ops consumer: every entry loads and answers from the tarball (\" + where + \")\");",
  "",
].join("\n");

/**
 * The Bun proof: one write and one read through `fromBunSql` against
 * `OPS_TEST_DATABASE_URL` when it is set (prints that it skipped otherwise).
 */
const OPS_BUN_DATABASE_MJS = [
  "// Under Bun: one write and one read through `fromBunSql` against",
  "// OPS_TEST_DATABASE_URL, in tables with a throwaway prefix that are removed",
  "// afterwards. Skipped when the URL is not set.",
  "import assert from \"node:assert/strict\";",
  "",
  "import { SQL } from \"bun\";",
  "import * as z from \"zod\";",
  "",
  "import { appConfig, defineOperation } from \"@mrmeg/ops\";",
  "import { fromBunSql, install, opsFor, status, uninstall } from \"@mrmeg/ops/server\";",
  "import { asCaller, readJournal } from \"@mrmeg/ops/testing\";",
  "",
  "const url = process.env.OPS_TEST_DATABASE_URL;",
  "if (!url) {",
  "  console.log(\"bun database: skipped (OPS_TEST_DATABASE_URL is not set)\");",
  "  process.exit(0);",
  "}",
  "// The same guard as the package's database suites.",
  "const parsed = new URL(url);",
  "const database = decodeURIComponent(parsed.pathname.replace(/^\\//, \"\"));",
  "if (![\"localhost\", \"127.0.0.1\", \"::1\", \"[::1]\"].includes(parsed.hostname) || !/test/i.test(database)) {",
  "  throw new Error(\"Refusing OPS_TEST_DATABASE_URL: the host must be loopback and the database name must contain \\\"test\\\"\");",
  "}",
  "",
  "const sql = new SQL(url, { max: 2 });",
  "const prefix = \"ops_smoke_\" + Math.random().toString(36).slice(2, 8) + \"_\";",
  "const notes = prefix + \"notes\";",
  "const adapter = fromBunSql(sql);",
  "try {",
  "  await sql.unsafe('create table \"' + notes + '\" (id serial primary key, title text not null, created_at timestamptz not null)');",
  "  assert.deepEqual((await install(adapter, { prefix })).applied, [1, 2, 3]);",
  "",
  "  const addNote = defineOperation({",
  "    name: \"notes.add\",",
  "    title: \"Add a note\",",
  "    kind: \"create\",",
  "    openWorld: false,",
  "    access: \"user\",",
  "    input: z.object({ title: z.string() }),",
  "    output: z.object({ id: z.number(), title: z.string(), createdAt: z.iso.datetime() }),",
  "  });",
  "  const listNotes = defineOperation({",
  "    name: \"notes.list\",",
  "    title: \"List notes\",",
  "    kind: \"read\",",
  "    openWorld: false,",
  "    access: \"user\",",
  "    input: z.object({}),",
  "    output: z.object({ notes: z.array(z.object({ id: z.number(), title: z.string() })) }),",
  "  });",
  "  const { implement, createRuntime } = opsFor();",
  "  const runtime = createRuntime({",
  "    adapter,",
  "    prefix,",
  "    logger: { info() {}, warn() {}, error() {} },",
  "    operations: [",
  "      implement(addNote, async (input, ctx) => {",
  "        const createdAt = ctx.now().toISOString();",
  "        const [row] = await ctx.db.unsafe('insert into \"' + notes + '\" (title, created_at) values ($1, $2::timestamptz) returning id, title', [input.title, createdAt]);",
  "        return { id: Number(row.id), title: row.title, createdAt };",
  "      }),",
  "      implement(listNotes, async (_input, ctx) => ({ notes: [...(await ctx.db.unsafe('select id, title from \"' + notes + '\" order by id'))] })),",
  "    ],",
  "  });",
  "  const me = asCaller(runtime, { subject: \"smoke\" });",
  "  const added = await me.call(addNote, { title: \"From Bun\" }, \"smoke-1\");",
  "  assert.equal(added.status, \"done\");",
  "  assert.equal(added.data.title, \"From Bun\");",
  "  const again = await me.call(addNote, { title: \"From Bun\" }, \"smoke-1\");",
  "  assert.deepEqual(again, { ...added, replayed: true });",
  "  assert.deepEqual(await me.data(listNotes, {}), { notes: [{ id: added.data.id, title: \"From Bun\" }] });",
  "  const journal = await readJournal(runtime, added.journalId);",
  "  assert.equal(journal.status, \"done\");",
  "  assert.equal(journal.createdAt, Date.parse(added.data.createdAt));",
  "  assert.deepEqual(journal.input, { title: \"From Bun\" });",
  "",
  "  // Flags and settings, and app.config reading them, through Bun's driver.",
  "  assert.deepEqual((await runtime.flags.set(\"beta\", { mode: \"users\", userIds: [\"smoke\"] })).userIds, [\"smoke\"]);",
  "  assert.equal((await runtime.flags.set(\"beta\", { mode: \"off\" })).userIds[0], \"smoke\");",
  "  await runtime.flags.set(\"beta\", { mode: \"users\" });",
  "  await runtime.settings.set(\"minimum_app_version\", { ios: \"1.4.0\" });",
  "  assert.deepEqual(await runtime.settings.get(\"minimum_app_version\"), { ios: \"1.4.0\" });",
  "  const config = await asCaller(runtime, { subject: \"smoke\" }, { surface: \"app\", platform: \"ios\" }).data(appConfig, {});",
  "  assert.deepEqual(config, { flags: { beta: true }, minimumVersion: \"1.4.0\", updateUrl: null });",
  "  console.log(\"bun database: a write (replayed once), a read, flags, settings and app.config through fromBunSql on bun \" + Bun.version);",
  "} finally {",
  "  await uninstall(adapter, { prefix });",
  "  await sql.unsafe('drop table if exists \"' + notes + '\"');",
  "  assert.equal((await status(adapter, { prefix })).tables.length, 0);",
  "  await sql.close();",
  "}",
  "",
].join("\n");

/**
 * Registry modules for the `ops-snapshot` bin, in TypeScript (the bin runs
 * with Bun, which imports them as they are): the released registry, one
 * changed only by addition, and one with a breaking change.
 */
function opsRegistryTs({ getNoteInput, getNoteOutput, getNoteErrors, extra = "" }) {
  return [
    "import * as z from \"zod\";",
    "",
    "import { defineOperation } from \"@mrmeg/ops\";",
    "",
    "export const getNote = defineOperation({",
    "  name: \"notes.get\",",
    "  title: \"Get a note\",",
    "  kind: \"read\",",
    "  openWorld: false,",
    "  access: \"user\",",
    `  input: ${getNoteInput},`,
    `  output: ${getNoteOutput},`,
    `  errors: ${getNoteErrors},`,
    "});",
    "export const addNote = defineOperation({",
    "  name: \"notes.add\",",
    "  title: \"Add a note\",",
    "  kind: \"create\",",
    "  openWorld: false,",
    "  access: \"user\",",
    "  input: z.object({ title: z.string() }),",
    "  output: z.object({ id: z.string(), title: z.string() }),",
    "});",
    "// Internal: never snapshotted.",
    "const recordNote = defineOperation({",
    "  name: \"notes.record\",",
    "  title: \"Record a note\",",
    "  kind: \"create\",",
    "  internal: true,",
    "  openWorld: false,",
    "  access: \"user\",",
    "  input: z.object({ id: z.string() }),",
    "  output: z.object({ id: z.string() }),",
    "});",
    extra,
    "export const operations = [getNote, addNote, recordNote];",
    "",
  ].join("\n");
}

const OPS_REGISTRY_RELEASED = {
  getNoteInput: "z.object({ id: z.string() })",
  getNoteOutput: "z.object({ id: z.string(), title: z.string() })",
  getNoteErrors: "{ note_not_found: \"That note is gone. Refresh the list.\" }",
};

const OPS_REGISTRY_FILES = {
  "registry.ts": opsRegistryTs(OPS_REGISTRY_RELEASED),
  // A new optional input field, a new output field, a new error code and a new operation: allowed.
  "registry-extended.ts": opsRegistryTs({
    getNoteInput: "z.object({ id: z.string(), expand: z.boolean().optional() })",
    getNoteOutput: "z.object({ id: z.string(), title: z.string(), pinned: z.boolean() })",
    getNoteErrors: "{ note_not_found: \"That note is gone. Refresh the list.\", note_locked: \"Someone is editing it.\" }",
    extra: "export const listNotes = defineOperation({ name: \"notes.list\", title: \"List notes\", kind: \"read\", openWorld: false, access: \"user\", input: z.object({}), output: z.object({ ids: z.array(z.string()) }) });",
  }),
  // The released output loses a field: a breaking change.
  "registry-broken.ts": opsRegistryTs({ ...OPS_REGISTRY_RELEASED, getNoteOutput: "z.object({ id: z.string() })" }),
};

/** A flat config with the package's layer rules, as an app writes it. */
const OPS_ESLINT_CONFIG_MJS = [
  "import tsParser from \"@typescript-eslint/parser\";",
  "import { opsLint } from \"@mrmeg/ops/eslint\";",
  "",
  "export default [",
  "  { files: [\"**/*.ts\"], languageOptions: { parser: tsParser, ecmaVersion: \"latest\", sourceType: \"module\" } },",
  "  ...opsLint(),",
  "];",
  "",
].join("\n");

/** One file per layer, each with what its rule should (or should not) report. */
const OPS_ESLINT_LAYER_FILES = {
  "core/notes/operations.ts": [
    "import * as z from \"zod\";",
    "import { defineOperation } from \"@mrmeg/ops\";",
    "import { db } from \"../../server/db\";",
    "",
    "export const getNote = defineOperation({",
    "  name: \"notes.get\",",
    "  title: \"Get a note\",",
    "  kind: \"read\",",
    "  openWorld: false,",
    "  access: \"user\",",
    "  input: z.object({ id: z.string() }),",
    "  output: z.object({ id: z.string() }).passthrough(),",
    "});",
    "void db;",
    "",
  ].join("\n"),
  "client/logic/notes/draft.ts": "import { useState } from \"react\";\nimport { createOpsClient } from \"@mrmeg/ops/client\";\nvoid useState;\nvoid createOpsClient;\n",
  "client/features/notes/screen.ts": "import type { Row } from \"@/server/db\";\nimport { db } from \"@/server/db\";\nexport type { Row };\nvoid db;\n",
  "app/api/notes+api.ts": "import { db } from \"@/server/db\";\nvoid db;\n",
  "server/db.ts": "export const db = {};\nexport type Row = { id: string };\n",
  "server/notes/handlers.ts": [
    "import { OpError } from \"@mrmeg/ops\";",
    "import { formatNote } from \"../../client/features/notes/format\";",
    "declare const implement: (definition: unknown, handler: () => Promise<unknown>) => unknown;",
    "declare const getNote: unknown;",
    "export const handler = implement(getNote, async () => {",
    "  throw new OpError(\"note_not_found\");",
    "});",
    "void formatNote;",
    "",
  ].join("\n"),
  "client/features/notes/__tests__/screen.test.ts": "import { db } from \"@/server/db\";\nvoid db;\n",
  // A web loader module (loader.ts, *.loader.ts) runs on the server only: no report.
  "client/features/notes/loader.ts": "export const load = async () => (await import(\"@/server/db\")).db;\n",
  "client/features/notes/list.loader.ts": "import { db } from \"@/server/db\";\nexport const load = () => db;\n",
};

/** Lints the fixture through ESLint's own API and checks every rule fired where it should, and nowhere else. */
const OPS_ESLINT_RUN_MJS = [
  "import assert from \"node:assert/strict\";",
  "import { relative } from \"node:path\";",
  "",
  "import { ESLint } from \"eslint\";",
  "",
  "const eslint = new ESLint({ cwd: process.cwd() });",
  "const results = await eslint.lintFiles([\"core\", \"client\", \"app\", \"server\"]);",
  "const found = results",
  "  .flatMap((result) => result.messages.map((message) => `${relative(process.cwd(), result.filePath)}: ${message.ruleId ?? message.message}`))",
  "  .sort();",
  "assert.deepEqual(found, [",
  "  \"client/features/notes/screen.ts: ops/no-server-in-client\",",
  "  \"client/logic/notes/draft.ts: ops/client-logic-imports\",",
  "  \"core/notes/operations.ts: ops/core-imports\",",
  "  \"core/notes/operations.ts: ops/no-loose-output\",",
  "  \"server/notes/handlers.ts: ops/no-client-in-server\",",
  "  \"server/notes/handlers.ts: ops/refuse-with-ctx\",",
  "]);",
  "const messages = results.flatMap((result) => result.messages.map((message) => message.message));",
  "assert.ok(messages.every((message) => message.length > 60), \"every message names the fix\");",
  "console.log(\"ops eslint consumer: every layer rule reports from the tarball under ESLint \" + ESLint.version);",
  "",
].join("\n");

/** `opsLint` typed for a consumer on NodeNext with no Node types. */
const OPS_ESLINT_TYPES_TS = [
  "import type { Linter } from \"eslint\";",
  "",
  "import { opsLint, plugin, type OpsLintOptions } from \"@mrmeg/ops/eslint\";",
  "",
  "const options: OpsLintOptions = { core: \"domain\", aliases: { \"~/\": \"\" }, ignores: [], loaderFiles: [\"loader.ts\", \"*.loader.ts\"] };",
  "const configs: Linter.Config[] = opsLint(options);",
  "void configs;",
  "void plugin.rules;",
  "// @ts-expect-error not an option (only fails if the types are real)",
  "opsLint({ layers: true });",
  "",
].join("\n");

/**
 * Per-package fixtures. `files` receives `{ tarball, extraTarballs, rootPackage,
 * manifest, peerDependencies }` and returns the fixture's files keyed by relative
 * path. `steps` run after `bun install` in fixture order. `extraPackages` maps a
 * name to another workspace package directory, which is built and packed too and
 * arrives in `extraTarballs` under that name — the lint plugin's fixture needs the
 * UI tarball, because the manifest it reads ships inside it.
 */
/**
 * Plain-Node use of `@mrmeg/email` from the packed tarball: a brand, the
 * verification code email, the Cognito templates and the SES input, with no
 * dependencies, no Bun and no TypeScript.
 */
const EMAIL_RUNTIME_MJS = [
  "import assert from 'node:assert/strict';",
  "import { cognitoTemplates, defineEmailBrand, toSesV2Input, verificationCode } from '@mrmeg/email';",
  "",
  "assert.match(String(import.meta.resolve('@mrmeg/email')), /node_modules\\/@mrmeg\\/email\\/dist\\/index\\.js$/);",
  "const brand = defineEmailBrand({ name: 'Smoke', url: 'https://smoke.example.com', from: { email: 'hello@smoke.example.com' } });",
  "const email = verificationCode(brand, { code: '482913', purpose: 'signIn' });",
  "assert.equal(email.subject, 'Your Smoke sign-in code');",
  "assert.match(email.text, /verification code is:\\s+482913/);",
  "assert.ok(email.html.includes('@media (prefers-color-scheme: dark)'));",
  "const cognito = cognitoTemplates(brand);",
  "assert.ok(cognito.verification.html.includes('{####}'));",
  "assert.ok(cognito.invite.html.includes('{username}') && cognito.invite.html.includes('{####}'));",
  "assert.ok(cognito.verification.html.length <= 20000 && cognito.invite.html.length <= 20000);",
  "assert.equal(toSesV2Input(email, { to: 'a@example.org' }).FromEmailAddress, '\"Smoke\" <hello@smoke.example.com>');",
  "assert.throws(() => verificationCode(defineEmailBrand({ name: 'Smoke', url: 'http://localhost:3000' }), { code: '1' }), /localhost/);",
  "console.log('email consumer: renders verificationCode and cognitoTemplates from the tarball in Node');",
  "",
].join("\n");

/** The `--brand` module the bin loads: plain ESM, its default export a defined brand. */
const EMAIL_BRAND_MJS = [
  "import { defineEmailBrand } from '@mrmeg/email';",
  "",
  "export default defineEmailBrand({ name: 'Smoke', url: 'https://smoke.example.com', support: { email: 'help@smoke.example.com' } });",
  "",
].join("\n");

/** What the bin wrote: every preview, the index, and both Cognito templates. */
const EMAIL_FILES_MJS = [
  "import assert from 'node:assert/strict';",
  "import { readdirSync, readFileSync } from 'node:fs';",
  "",
  "const previews = readdirSync('previews');",
  "const texts = previews.filter((file) => file.endsWith('.txt'));",
  "assert.ok(texts.length > 0);",
  "for (const file of texts) assert.ok(previews.includes(file.replace(/\\.txt$/, '.html')), file);",
  "assert.ok(previews.includes('cognito-invite.html'));",
  "assert.ok(readFileSync('previews/index.html', 'utf8').includes('Smoke email previews'));",
  "assert.ok(readFileSync('previews/verificationCode.txt', 'utf8').startsWith('Subject: Your Smoke sign-in code'));",
  "assert.deepEqual(readdirSync('cognito').sort(), ['invite.html', 'invite.subject.txt', 'verification-code.html', 'verification-code.subject.txt']);",
  "assert.ok(readFileSync('cognito/verification-code.html', 'utf8').includes('{####}'));",
  "console.log('email consumer: the bin wrote the previews and the Cognito templates');",
  "",
].join("\n");

/**
 * The declarations under a portable compile: no Node, Bun or DOM types, as in a
 * Cloudflare Worker or a Convex function.
 */
const EMAIL_TYPES_TS = [
  "import {",
  "  defineEmailBrand,",
  "  heading,",
  "  paragraph,",
  "  renderEmail,",
  "  toSesV2Input,",
  "  verificationCode,",
  "  type EmailBrand,",
  "  type RenderedEmail,",
  "  type SesV2SendEmailInput,",
  "} from '@mrmeg/email';",
  "",
  "const brand: EmailBrand = defineEmailBrand({ name: 'Smoke', url: 'https://smoke.example.com', from: { email: 'hello@smoke.example.com' } });",
  "const code: RenderedEmail = verificationCode(brand, { code: '482913', purpose: 'signUp' });",
  "const note: RenderedEmail = renderEmail({ brand, mode: 'letter', kind: 'transactional', subject: 'Hi', preheader: '', blocks: [heading('Hi'), paragraph('Hello.')] });",
  "const input: SesV2SendEmailInput = toSesV2Input(code, { to: 'a@example.org' });",
  "// @ts-expect-error purpose is one of four",
  "verificationCode(brand, { code: '1', purpose: 'login' });",
  "export { input, note };",
  "",
].join("\n");

const PACKAGES = {
  ui: {
    dir: "packages/ui",
    packageName: "@mrmeg/expo-ui",
    exportChecks: [
      { entrypoint: "@mrmeg/expo-ui", key: ".", wildcardReplacement: "" },
      { entrypoint: "@mrmeg/expo-ui/components", key: "./components", wildcardReplacement: "" },
      { entrypoint: "@mrmeg/expo-ui/components/Button", key: "./components/*", wildcardReplacement: "Button" },
      { entrypoint: "@mrmeg/expo-ui/constants", key: "./constants", wildcardReplacement: "" },
      { entrypoint: "@mrmeg/expo-ui/constants/colors", key: "./constants/*", wildcardReplacement: "colors" },
      { entrypoint: "@mrmeg/expo-ui/hooks", key: "./hooks", wildcardReplacement: "" },
      { entrypoint: "@mrmeg/expo-ui/hooks/useTheme", key: "./hooks/*", wildcardReplacement: "useTheme" },
      // Platform-split: its `react-native` target is the Reanimated file, which
      // an exact `./hooks/*` target would never reach on native.
      { entrypoint: "@mrmeg/expo-ui/hooks/useCollapse", key: "./hooks/useCollapse", wildcardReplacement: "" },
      { entrypoint: "@mrmeg/expo-ui/state", key: "./state", wildcardReplacement: "" },
      { entrypoint: "@mrmeg/expo-ui/state/globalUIStore", key: "./state/*", wildcardReplacement: "globalUIStore" },
      { entrypoint: "@mrmeg/expo-ui/lib", key: "./lib", wildcardReplacement: "" },
      { entrypoint: "@mrmeg/expo-ui/lib/i18n", key: "./lib/*", wildcardReplacement: "i18n" },
      { entrypoint: "@mrmeg/expo-ui/lib/floatingOverlays", key: "./lib/*", wildcardReplacement: "floatingOverlays" },
      // Platform-split, and a `.tsx` module: `./lib/*` alone reaches neither file.
      { entrypoint: "@mrmeg/expo-ui/lib/MotionView", key: "./lib/MotionView", wildcardReplacement: "" },
      // Private modules `./lib/*` would otherwise hand out: a `null` target each.
      { entrypoint: "@mrmeg/expo-ui/lib/scopeContexts", key: "./lib/scopeContexts", blocked: true },
      { entrypoint: "@mrmeg/expo-ui/lib/loadNativeFonts", key: "./lib/loadNativeFonts", blocked: true },
      { entrypoint: "@mrmeg/expo-ui/lib/floatingOverlayRegistry", key: "./lib/floatingOverlayRegistry", blocked: true },
      { entrypoint: "@mrmeg/expo-ui/lib/modalLayer", key: "./lib/modalLayer", blocked: true },
      { entrypoint: "@mrmeg/expo-ui/lib/screenReaderFocus", key: "./lib/screenReaderFocus", blocked: true },
      { entrypoint: "@mrmeg/expo-ui/state/lookScope", key: "./state/lookScope", wildcardReplacement: "" },
      // The file an app lists in Jest's `setupFiles`: copied into dist by the build.
      { entrypoint: "@mrmeg/expo-ui/jest-setup", key: "./jest-setup", wildcardReplacement: "" },
      {
        entrypoint: "@mrmeg/expo-ui/design-system.json",
        key: "./design-system.json",
        wildcardReplacement: "",
      },
    ],
    requiredDocs: [
      "dist/design-system.json",
      "dist/icons/lucide.json",
      "dist/icons/LICENSE.lucide",
      "bin/expo-ui-icons.mjs",
      "bin/expo-ui-agents.mjs",
      "docs/components/index.md",
    ],
    fixtures: [
      {
        prefix: "expo-ui-consumer-",
        install: ["install"],
        files: ({ tarball, rootPackage, peerDependencies }) => ({
          "package.json": json({
            name: "expo-ui-consumer-smoke",
            private: true,
            type: "module",
            main: "index.ts",
            dependencies: {
              "@mrmeg/expo-ui": tarball,
              ...peerDependencies,
              // Not UI peers, but what any Expo app needs to export for web.
              "@expo/metro-runtime": rootPackage.dependencies["@expo/metro-runtime"],
              "react-dom": rootPackage.dependencies["react-dom"],
            },
            devDependencies: {
              "@types/react": rootPackage.devDependencies["@types/react"],
              typescript: rootPackage.devDependencies.typescript,
            },
          }),
          "app.json": json({
            expo: {
              name: "Expo UI Consumer Smoke",
              slug: "expo-ui-consumer-smoke",
              platforms: ["ios", "android", "web"],
            },
          }),
          "tsconfig.json": json({
            compilerOptions: {
              strict: true,
              module: "ESNext",
              moduleResolution: "Bundler",
              jsx: "react-jsx",
              skipLibCheck: true,
              noEmit: true,
            },
            include: ["index.ts", "index.tsx", "App.tsx"],
          }),
          "index.ts": [
            "import { registerRootComponent } from \"expo\";",
            "import App from \"./App\";",
            "",
            "registerRootComponent(App);",
            "",
          ].join("\n"),
          "App.tsx": UI_APP_TSX,
          "index.tsx": UI_INDEX_TSX,
          "runtime-check.mjs": UI_RUNTIME_CHECK_MJS,
          // A name outside the package builtins: the installed bin compiles it
          // from the shipped snapshot, and `tsc` proves the generated
          // `IconRegistry` augmentation merges with the shipped declarations.
          "client/icons.json": json({ icons: ["archive"], tabIcons: [] }),
        }),
        steps: [
          { kind: "assert-surface" },
          {
            kind: "run",
            command: "bun",
            args: ["x", "expo-ui-icons"],
            expectStdout: "Wrote client/icons.generated.ts (1 icon,",
          },
          { kind: "run", command: "bun", args: ["x", "expo-ui-icons", "--check"] },
          {
            // The bin the package ships writes its own index into the app's
            // AGENTS.md (created here) and `--check` then passes on it.
            kind: "run",
            command: "bun",
            args: ["x", "expo-ui-agents"],
            expectStdout: "Wrote AGENTS.md (@mrmeg/expo-ui@",
          },
          { kind: "run", command: "bun", args: ["x", "expo-ui-agents", "--check"] },
          {
            // The section must name the installed release, read back from the
            // fixture's node_modules so the step also holds for `--tarball`.
            kind: "run",
            command: "node",
            args: [
              "-e",
              [
                'const fs = require("node:fs");',
                'const { version } = JSON.parse(fs.readFileSync("node_modules/@mrmeg/expo-ui/package.json", "utf8"));',
                'const agents = fs.readFileSync("AGENTS.md", "utf8");',
                "for (const expected of [",
                '  "<!-- @mrmeg/packages:start -->",',
                "  `Installed: @mrmeg/expo-ui@${version}`,",
                '  "### @mrmeg/expo-ui",',
                '  "`node_modules/@mrmeg/expo-ui/LLM_USAGE.md`",',
                "]) {",
                "  if (!agents.includes(expected)) throw new Error(`AGENTS.md is missing ${JSON.stringify(expected)}`);",
                "}",
                "console.log(`AGENTS.md section names @mrmeg/expo-ui@${version}`);",
              ].join("\n"),
            ],
          },
          { kind: "run", command: "bun", args: ["x", "tsc", "--noEmit"] },
          { kind: "run", command: "node", args: ["runtime-check.mjs"] },
          {
            // The lint plugin reads this file out of an installed release, so the
            // tarball must carry a manifest this plugin's schema version accepts.
            kind: "run",
            command: "node",
            args: [
              "-e",
              [
                'const manifest = require("@mrmeg/expo-ui/design-system.json");',
                `if (manifest.schemaVersion !== ${MANIFEST_SCHEMA_VERSION}) {`,
                `  throw new Error(\`design-system.json schemaVersion \${manifest.schemaVersion} !== ${MANIFEST_SCHEMA_VERSION}\`);`,
                "}",
                "if (!Array.isArray(manifest.components) || manifest.components.length === 0) {",
                '  throw new Error("design-system.json lists no components");',
                "}",
                "console.log(`design-system.json: ${manifest.components.length} components`);",
              ].join("\n"),
            ],
          },
          { kind: "expo-export", platform: "ios" },
          { kind: "expo-export", platform: "android" },
          {
            // A consumer's install decides whether the web bundle gets two copies
            // of a Radix module, and two copies is the AlertDialog crash. The
            // expected packages prove the bundle took the Radix path at all.
            kind: "expo-export",
            platform: "web",
            singletons: {
              expect: ["@radix-ui/react-alert-dialog", "@radix-ui/react-slot", "react-dom"],
            },
          },
        ],
      },
    ],
  },
  media: {
    dir: "packages/media",
    packageName: "@mrmeg/expo-media",
    exportChecks: [
      { entrypoint: "@mrmeg/expo-media", key: "." },
      { entrypoint: "@mrmeg/expo-media/client", key: "./client" },
      { entrypoint: "@mrmeg/expo-media/react-query", key: "./react-query" },
      { entrypoint: "@mrmeg/expo-media/processing", key: "./processing" },
      {
        entrypoint: "@mrmeg/expo-media/processing/image-compression",
        key: "./processing/image-compression",
      },
      {
        entrypoint: "@mrmeg/expo-media/processing/image-compression/config",
        key: "./processing/image-compression/config",
      },
      {
        entrypoint: "@mrmeg/expo-media/processing/video-conversion",
        key: "./processing/video-conversion",
      },
      {
        // Not a module: the FFmpeg worker script the app serves same-origin.
        entrypoint: "@mrmeg/expo-media/processing/video-conversion/ffmpeg-worker.js",
        key: "./processing/video-conversion/ffmpeg-worker.js",
      },
      {
        entrypoint: "@mrmeg/expo-media/processing/video-thumbnails",
        key: "./processing/video-thumbnails",
      },
      { entrypoint: "@mrmeg/expo-media/picker", key: "./picker" },
      { entrypoint: "@mrmeg/expo-media/upload-queue", key: "./upload-queue" },
      { entrypoint: "@mrmeg/expo-media/server", key: "./server" },
      { entrypoint: "@mrmeg/expo-media/worker", key: "./worker" },
    ],
    requiredDocs: ["README.md", "CHANGELOG.md", "LLM_USAGE.md", "llms.txt", "llms-full.md"],
    fixtures: [
      {
        // Peer-free install: proves the core and server entrypoints load without
        // React Native or Expo present.
        prefix: "expo-media-minimal-consumer-",
        install: ["install", "--omit", "peer"],
        files: ({ tarball }) => ({
          "package.json": json({
            name: "expo-media-minimal-consumer-smoke",
            private: true,
            type: "module",
            dependencies: {
              "@mrmeg/expo-media": tarball,
            },
          }),
          "runtime.mjs": [
            "const root = await import('@mrmeg/expo-media');",
            "const server = await import('@mrmeg/expo-media/server');",
            "const worker = await import('@mrmeg/expo-media/worker');",
            "if (!root.createMediaConfig || !server.createMediaHandlers) {",
            "  throw new Error('Minimal core/server consumer could not load package entrypoints');",
            "}",
            "if (!worker.createMediaWorker || !worker.createKvTokenAuthorizer) {",
            "  throw new Error('Minimal worker consumer could not load the worker entrypoint');",
            "}",
            "// What a consumer's metro.config.js or server does to serve the FFmpeg worker.",
            "const { createRequire } = await import('node:module');",
            "const ffmpegWorker = createRequire(import.meta.url).resolve('@mrmeg/expo-media/processing/video-conversion/ffmpeg-worker.js');",
            "if (!ffmpegWorker.endsWith('/dist/processing/videoConversion/ffmpeg-worker.js')) {",
            "  throw new Error(`FFmpeg worker resolved to ${ffmpegWorker}`);",
            "}",
            "",
          ].join("\n"),
        }),
        steps: [
          { kind: "assert-surface" },
          { kind: "run", command: "node", args: ["runtime.mjs"] },
        ],
      },
      {
        prefix: "expo-media-consumer-",
        install: ["install"],
        files: ({ tarball, rootPackage, peerDependencies }) => ({
          "package.json": json({
            name: "expo-media-consumer-smoke",
            private: true,
            type: "module",
            dependencies: {
              "@mrmeg/expo-media": tarball,
              ...peerDependencies,
              react: rootPackage.dependencies.react,
              "react-native": rootPackage.dependencies["react-native"],
            },
            devDependencies: {
              "@types/react": rootPackage.devDependencies["@types/react"],
              "@types/node": rootPackage.devDependencies["@types/node"],
              typescript: rootPackage.devDependencies.typescript,
            },
          }),
          "tsconfig.json": json({
            compilerOptions: {
              strict: true,
              module: "ESNext",
              moduleResolution: "Bundler",
              jsx: "react-jsx",
              skipLibCheck: true,
              noEmit: true,
              types: ["node"],
            },
            include: ["*.ts", "*.tsx"],
          }),
          "root-runtime.mjs": [
            "const root = await import('@mrmeg/expo-media');",
            "if (!root.createMediaConfig || !root.resolveContentTypeExtension) {",
            "  throw new Error('Root media entrypoint did not expose shared contracts');",
            "}",
            "",
          ].join("\n"),
          "index.tsx": MEDIA_INDEX_TSX,
        }),
        steps: [
          { kind: "assert-surface" },
          { kind: "run", command: "bun", args: ["x", "tsc", "--noEmit"] },
          { kind: "run", command: "node", args: ["root-runtime.mjs"] },
        ],
      },
    ],
  },
  purchases: {
    dir: "packages/purchases",
    packageName: "@mrmeg/expo-purchases",
    exportChecks: [
      { entrypoint: "@mrmeg/expo-purchases", key: "." },
      { entrypoint: "@mrmeg/expo-purchases/server", key: "./server" },
    ],
    requiredDocs: ["README.md", "CHANGELOG.md", "LLM_USAGE.md", "llms.txt", "llms-full.md"],
    fixtures: [
      {
        // Peer-free install: proves `/server` loads without React, React Native,
        // zustand, or either RevenueCat SDK present.
        prefix: "expo-purchases-minimal-consumer-",
        install: ["install", "--omit", "peer"],
        files: ({ tarball }) => ({
          "package.json": json({
            name: "expo-purchases-minimal-consumer-smoke",
            private: true,
            type: "module",
            dependencies: {
              "@mrmeg/expo-purchases": tarball,
            },
          }),
          "runtime.mjs": [
            "const server = await import('@mrmeg/expo-purchases/server');",
            "const event = server.parseRevenueCatWebhook({",
            "  event: { id: 'e1', type: 'INITIAL_PURCHASE', app_user_id: 'u1', entitlement_ids: ['pro'], event_timestamp_ms: 1, price: 9.99 },",
            "});",
            "if (!event) throw new Error('Minimal server consumer could not parse a webhook event');",
            "const rows = server.buildLedgerRows(event, { userId: 'u1' });",
            "if (rows.length !== 1 || rows[0].eventType !== 'purchased' || rows[0].amountCents !== 999) {",
            "  throw new Error('Minimal server consumer produced unexpected ledger rows');",
            "}",
            "if (!server.isAuthorizedWebhook('Bearer s', 's') || typeof server.createWebhookHandler !== 'function') {",
            "  throw new Error('Minimal server consumer could not load the webhook helpers');",
            "}",
            "",
          ].join("\n"),
        }),
        steps: [
          { kind: "assert-surface" },
          { kind: "run", command: "node", args: ["runtime.mjs"] },
        ],
      },
      {
        prefix: "expo-purchases-consumer-",
        install: ["install"],
        files: ({ tarball, rootPackage, peerDependencies }) => ({
          "package.json": json({
            name: "expo-purchases-consumer-smoke",
            private: true,
            type: "module",
            dependencies: {
              "@mrmeg/expo-purchases": tarball,
              ...peerDependencies,
              "@react-native-async-storage/async-storage":
                rootPackage.dependencies["@react-native-async-storage/async-storage"],
              react: rootPackage.dependencies.react,
              "react-native": rootPackage.dependencies["react-native"],
            },
            devDependencies: {
              "@types/react": rootPackage.devDependencies["@types/react"],
              "@types/node": rootPackage.devDependencies["@types/node"],
              typescript: rootPackage.devDependencies.typescript,
            },
          }),
          "tsconfig.json": json({
            compilerOptions: {
              strict: true,
              module: "ESNext",
              moduleResolution: "Bundler",
              jsx: "react-jsx",
              skipLibCheck: true,
              noEmit: true,
              types: ["node"],
            },
            include: ["*.ts", "*.tsx"],
          }),
          "index.tsx": PURCHASES_INDEX_TSX,
        }),
        steps: [
          { kind: "assert-surface" },
          { kind: "run", command: "bun", args: ["x", "tsc", "--noEmit"] },
        ],
      },
    ],
  },
  lint: {
    dir: "packages/lint",
    packageName: "@mrmeg/eslint-plugin-expo-ui",
    // The plugin is plain CommonJS with no `exports` map: `assert-surface` has
    // nothing to index, so the shipped files are listed as docs instead.
    exportChecks: [],
    requiredDocs: [
      "index.js",
      "bin/cli.js",
      "lib/manifest.js",
      "rules/no-restyle.js",
      "README.md",
      "CHANGELOG.md",
    ],
    fixtures: [
      {
        prefix: "expo-ui-lint-consumer-",
        // The UI tarball's peers (react, react-native, expo, …) are irrelevant to
        // reading its manifest, and installing them would double the fixture's
        // install for nothing.
        extraPackages: { ui: "packages/ui" },
        install: ["install", "--omit", "peer"],
        files: ({ tarball, extraTarballs, rootPackage, peerDependencies }) => ({
          "package.json": json({
            name: "expo-ui-lint-consumer-smoke",
            private: true,
            dependencies: {
              "@mrmeg/eslint-plugin-expo-ui": tarball,
              ...peerDependencies,
              // The packed tarball, not the root manifest's `workspace:*`: this
              // fixture is outside the workspace. After the peers, because
              // `@mrmeg/expo-ui` is one of them.
              "@mrmeg/expo-ui": extraTarballs.ui,
              // `@typescript-eslint/parser` peer-depends on typescript, and this
              // fixture omits peers, so it has to be asked for by name.
              typescript: rootPackage.devDependencies.typescript,
            },
          }),
          "eslint.config.mjs": LINT_ESLINT_CONFIG_MJS,
          "src/fixture.tsx": LINT_FIXTURE_TSX,
          "runtime.cjs": LINT_RUNTIME_CJS,
        }),
        steps: [
          { kind: "assert-surface" },
          { kind: "run", command: "node", args: ["runtime.cjs"] },
          {
            // The doctor is the consumer's own diagnosis: it must name the
            // manifest it read, not a source tree that does not exist here.
            kind: "run",
            command: "node",
            args: [
              "node_modules/@mrmeg/eslint-plugin-expo-ui/bin/cli.js",
              "--doctor",
              "src/fixture.tsx",
            ],
            expectStdout: "manifest @mrmeg/expo-ui@",
          },
        ],
      },
    ],
  },
  metro: {
    dir: "packages/metro",
    packageName: "@mrmeg/expo-metro",
    // Plain CommonJS, no build step.
    exportChecks: [
      { entrypoint: "@mrmeg/expo-metro", key: ".", wildcardReplacement: "" },
      { entrypoint: "@mrmeg/expo-metro/export-check", key: "./export-check", wildcardReplacement: "" },
    ],
    requiredDocs: ["index.js", "index.d.ts", "export-check.js", "export-check.d.ts", "README.md", "CHANGELOG.md", "LICENSE"],
    fixtures: [
      {
        prefix: "expo-metro-consumer-",
        // The optional `expo` peer is never loaded by the package, so the fixture
        // installs none: it proves the package works in a bare Node project.
        install: ["install", "--omit", "peer"],
        files: ({ tarball, rootPackage }) => ({
          "package.json": json({
            name: "expo-metro-consumer-smoke",
            private: true,
            dependencies: {
              "@mrmeg/expo-metro": tarball,
              "@types/node": rootPackage.devDependencies["@types/node"],
              typescript: rootPackage.devDependencies.typescript,
            },
          }),
          // Node16 resolution reads the `exports` map, as a consumer's does.
          "tsconfig.json": json({
            compilerOptions: {
              strict: true,
              module: "Node16",
              moduleResolution: "Node16",
              skipLibCheck: false,
              noEmit: true,
              types: ["node"],
            },
            include: ["*.ts"],
          }),
          "types.ts": METRO_TYPES_TS,
          "runtime.cjs": METRO_RUNTIME_CJS,
        }),
        steps: [
          { kind: "assert-surface" },
          { kind: "run", command: "bun", args: ["x", "tsc", "--noEmit"] },
          { kind: "run", command: "node", args: ["runtime.cjs"], expectStdout: "metro consumer: flags, resolver, export check, and package shape verified" },
        ],
      },
    ],
  },
  analytics: {
    dir: "packages/analytics",
    packageName: "@mrmeg/expo-analytics",
    exportChecks: [
      { entrypoint: "@mrmeg/expo-analytics", key: "." },
      { entrypoint: "@mrmeg/expo-analytics/web", key: "./web" },
      { entrypoint: "@mrmeg/expo-analytics/native", key: "./native" },
      { entrypoint: "@mrmeg/expo-analytics/metrics", key: "./metrics" },
      { entrypoint: "@mrmeg/expo-analytics/server", key: "./server" },
    ],
    requiredDocs: [
      "dist/cli/index.js",
      "README.md",
      "CHANGELOG.md",
      "LICENSE",
      "LLM_USAGE.md",
      "llms.txt",
      "llms-full.md",
    ],
    fixtures: [
      {
        // Peer-free install: every entry but `./native` loads without React
        // Native, and the bin runs from the consumer's `.bin`.
        prefix: "expo-analytics-minimal-consumer-",
        install: ["install", "--omit", "peer"],
        files: ({ tarball }) => ({
          "package.json": json({
            name: "expo-analytics-minimal-consumer-smoke",
            private: true,
            type: "module",
            dependencies: {
              "@mrmeg/expo-analytics": tarball,
            },
          }),
          "runtime.mjs": ANALYTICS_RUNTIME_MJS,
        }),
        steps: [
          { kind: "assert-surface" },
          {
            kind: "run",
            command: "node",
            args: ["runtime.mjs"],
            expectStdout: "analytics consumer: ., ./web, ./native, ./metrics and ./server load and work in Node",
          },
          {
            // Through the `.bin` link: the shebang, the executable bit and the
            // bin entry all have to be right for this to print the usage.
            kind: "run",
            command: "node_modules/.bin/expo-analytics",
            args: ["--help"],
            expectStdout: "Usage: expo-analytics <install|uninstall|status>",
          },
        ],
      },
      {
        prefix: "expo-analytics-consumer-",
        install: ["install"],
        files: ({ tarball, rootPackage, manifest, peerDependencies }) => ({
          "package.json": json({
            name: "expo-analytics-consumer-smoke",
            private: true,
            type: "module",
            dependencies: {
              "@mrmeg/expo-analytics": tarball,
              ...peerDependencies,
              react: rootPackage.dependencies.react,
              "react-native": rootPackage.dependencies["react-native"],
              // The driver a host brings; typed here against `fromPostgresJs`.
              postgres: manifest.devDependencies.postgres,
            },
            devDependencies: {
              "@types/node": rootPackage.devDependencies["@types/node"],
              typescript: rootPackage.devDependencies.typescript,
            },
          }),
          "tsconfig.json": json({
            compilerOptions: {
              strict: true,
              module: "ESNext",
              moduleResolution: "Bundler",
              target: "ES2022",
              lib: ["ES2022", "DOM"],
              skipLibCheck: true,
              noEmit: true,
              types: ["node"],
            },
            include: ["*.ts"],
          }),
          "index.ts": ANALYTICS_INDEX_TS,
        }),
        steps: [
          { kind: "assert-surface" },
          { kind: "run", command: "bun", args: ["x", "tsc", "--noEmit"] },
        ],
      },
    ],
  },
  ops: {
    dir: "packages/ops",
    packageName: "@mrmeg/ops",
    exportChecks: [
      { entrypoint: "@mrmeg/ops", key: "." },
      { entrypoint: "@mrmeg/ops/server", key: "./server" },
      { entrypoint: "@mrmeg/ops/http", key: "./http" },
      { entrypoint: "@mrmeg/ops/client", key: "./client" },
      { entrypoint: "@mrmeg/ops/react-query", key: "./react-query" },
      { entrypoint: "@mrmeg/ops/mcp", key: "./mcp" },
      { entrypoint: "@mrmeg/ops/testing", key: "./testing" },
      { entrypoint: "@mrmeg/ops/eslint", key: "./eslint" },
    ],
    requiredDocs: ["dist/snapshot/bin.js", "README.md", "CHANGELOG.md", "LICENSE", "LLM_USAGE.md", "llms.txt", "llms-full.md"],
    fixtures: [
      {
        // zod, the one required peer, is the only runtime dependency
        // installed: no driver, no React, no ESLint, no Node or Bun types.
        prefix: "ops-consumer-",
        install: ["install"],
        files: ({ tarball, rootPackage, peerDependencies }) => {
          // The optional ESLint peer gets its own fixture below.
          const { eslint: _eslint, ...requiredPeers } = peerDependencies;
          const compilerOptions = {
            target: "ES2022",
            lib: ["ES2023", "DOM"],
            types: [],
            strict: true,
            skipLibCheck: false,
            noEmit: true,
          };
          return {
            "package.json": json({
              name: "ops-consumer-smoke",
              private: true,
              type: "module",
              dependencies: {
                "@mrmeg/ops": tarball,
                ...requiredPeers,
              },
              devDependencies: {
                typescript: rootPackage.devDependencies.typescript,
              },
            }),
            ...OPS_REGISTRY_FILES,
            "tsconfig.bundler.json": json({
              compilerOptions: { ...compilerOptions, module: "ESNext", moduleResolution: "Bundler" },
              include: ["consumer.ts"],
            }),
            "tsconfig.nodenext.json": json({
              compilerOptions: { ...compilerOptions, module: "NodeNext", moduleResolution: "NodeNext" },
              include: ["consumer.ts"],
            }),
            "consumer.ts": OPS_CONSUMER_TS,
            "runtime.mjs": OPS_RUNTIME_MJS,
            "bun-database.mjs": OPS_BUN_DATABASE_MJS,
          };
        },
        steps: [
          { kind: "assert-surface" },
          { kind: "run", command: "bun", args: ["x", "tsc", "-p", "tsconfig.bundler.json"] },
          { kind: "run", command: "bun", args: ["x", "tsc", "-p", "tsconfig.nodenext.json"] },
          {
            kind: "run",
            command: "node",
            args: ["runtime.mjs"],
            expectStdout: "ops consumer: every entry loads and answers from the tarball (node ",
          },
          {
            kind: "run",
            command: "bun",
            args: ["runtime.mjs"],
            expectStdout: "ops consumer: every entry loads and answers from the tarball (bun ",
          },
          // Runs against OPS_TEST_DATABASE_URL when it is set; prints that it skipped otherwise.
          { kind: "run", command: "bun", args: ["bun-database.mjs"], expectStdout: "bun database: " },
          // The bin, through the `.bin` link (its shebang runs Bun, which imports the TypeScript registries).
          {
            kind: "run",
            command: "node_modules/.bin/ops-snapshot",
            args: ["write", "--registry", "registry.ts", "--out", "snapshot/operations.snapshot.json"],
            expectStdout: "ops-snapshot: wrote 2 operation definitions to snapshot/operations.snapshot.json",
          },
          {
            kind: "run",
            command: "node_modules/.bin/ops-snapshot",
            args: ["check", "--registry", "registry.ts", "--snapshot", "snapshot/operations.snapshot.json"],
            expectStdout: "no released operation definition in snapshot/operations.snapshot.json changed except by addition",
          },
          {
            kind: "run",
            command: "node_modules/.bin/ops-snapshot",
            args: ["check", "--registry", "registry-extended.ts", "--snapshot", "snapshot/operations.snapshot.json"],
            expectStdout: "New operations, not in the snapshot yet: notes.list.",
          },
          {
            kind: "run",
            command: "node_modules/.bin/ops-snapshot",
            args: ["check", "--registry", "registry-broken.ts", "--snapshot", "snapshot/operations.snapshot.json"],
            expectStatus: 1,
            expectStderr: "The fix is a new operation name",
          },
        ],
      },
      {
        // The optional peer: `./eslint` with ESLint and a TypeScript parser installed.
        prefix: "ops-eslint-consumer-",
        install: ["install"],
        files: ({ tarball, rootPackage, manifest, peerDependencies }) => ({
          "package.json": json({
            name: "ops-eslint-consumer-smoke",
            private: true,
            type: "module",
            dependencies: {
              "@mrmeg/ops": tarball,
              ...peerDependencies,
              eslint: dependencyVersion("eslint", rootPackage, manifest),
              "@typescript-eslint/parser": dependencyVersion("@typescript-eslint/parser", rootPackage, manifest),
            },
            devDependencies: {
              typescript: rootPackage.devDependencies.typescript,
            },
          }),
          "tsconfig.json": json({
            compilerOptions: {
              target: "ES2022",
              lib: ["ES2023"],
              types: [],
              module: "NodeNext",
              moduleResolution: "NodeNext",
              strict: true,
              // ESLint's own declarations are its business; this checks the package's.
              skipLibCheck: true,
              noEmit: true,
            },
            include: ["types.ts"],
          }),
          "eslint.config.mjs": OPS_ESLINT_CONFIG_MJS,
          "lint.mjs": OPS_ESLINT_RUN_MJS,
          "types.ts": OPS_ESLINT_TYPES_TS,
          ...OPS_ESLINT_LAYER_FILES,
        }),
        steps: [
          { kind: "run", command: "bun", args: ["x", "tsc", "-p", "tsconfig.json"] },
          { kind: "run", command: "node", args: ["lint.mjs"], expectStdout: "ops eslint consumer: every layer rule reports from the tarball" },
        ],
      },
    ],
  },
  email: {
    dir: "packages/email",
    packageName: "@mrmeg/email",
    exportChecks: [{ entrypoint: "@mrmeg/email", key: "." }],
    requiredDocs: ["dist/cli.js", "README.md", "CHANGELOG.md", "LICENSE", "LLM_USAGE.md", "llms.txt", "llms-full.md"],
    fixtures: [
      {
        // A bare Node project: the package has no dependencies and no peers.
        prefix: "email-consumer-",
        install: ["install"],
        files: ({ tarball, rootPackage }) => ({
          "package.json": json({
            name: "email-consumer-smoke",
            private: true,
            type: "module",
            dependencies: { "@mrmeg/email": tarball },
            devDependencies: { typescript: rootPackage.devDependencies.typescript },
          }),
          "tsconfig.json": json({
            compilerOptions: {
              strict: true,
              module: "ESNext",
              moduleResolution: "Bundler",
              target: "ES2022",
              lib: ["ES2022"],
              types: [],
              noEmit: true,
            },
            include: ["types.ts"],
          }),
          "runtime.mjs": EMAIL_RUNTIME_MJS,
          "brand.mjs": EMAIL_BRAND_MJS,
          "files.mjs": EMAIL_FILES_MJS,
          "types.ts": EMAIL_TYPES_TS,
        }),
        steps: [
          { kind: "assert-surface" },
          {
            kind: "run",
            command: "node",
            args: ["runtime.mjs"],
            expectStdout: "email consumer: renders verificationCode and cognitoTemplates from the tarball in Node",
          },
          {
            // Through the `.bin` link: the shebang, the executable bit and the bin entry.
            kind: "run",
            command: "node_modules/.bin/mrmeg-email",
            args: ["preview", "--brand", "brand.mjs", "--out", "previews"],
            expectStdout: "templates for Smoke to previews",
          },
          {
            kind: "run",
            command: "node_modules/.bin/mrmeg-email",
            args: ["cognito", "--brand", "brand.mjs", "--out", "cognito"],
            expectStdout: "mrmeg-email: wrote the Cognito templates for Smoke to cognito",
          },
          { kind: "run", command: "node", args: ["files.mjs"], expectStdout: "email consumer: the bin wrote the previews and the Cognito templates" },
          { kind: "run", command: "bun", args: ["x", "tsc", "-p", "tsconfig.json"] },
        ],
      },
    ],
  },
  platform: {
    dir: "packages/platform",
    packageName: "@mrmeg/expo-platform",
    exportChecks: ["push", "push/server", "links", "calendar", "plugins"].map((entry) => ({
      entrypoint: `@mrmeg/expo-platform/${entry}`,
      key: `./${entry}`,
    })),
    requiredDocs: ["README.md", "CHANGELOG.md", "LICENSE", "LLM_USAGE.md"],
    fixtures: [
      {
        prefix: "expo-platform-consumer-",
        // The required ops peer is supplied by its tarball while it is unpublished.
        install: ["install", "--omit", "peer"],
        extraPackages: { "@mrmeg/ops": "packages/ops" },
        files: ({ tarball, extraTarballs, rootPackage }) => ({
          "package.json": json({
            name: "expo-platform-consumer-smoke",
            private: true,
            type: "module",
            dependencies: { "@mrmeg/expo-platform": tarball, "@mrmeg/ops": extraTarballs["@mrmeg/ops"] },
            overrides: { "@mrmeg/ops": extraTarballs["@mrmeg/ops"] },
            devDependencies: {
              typescript: rootPackage.devDependencies.typescript,
              "@types/node": rootPackage.devDependencies["@types/node"],
            },
          }),
          "tsconfig.json": json({
            compilerOptions: {
              strict: true,
              module: "ESNext",
              moduleResolution: "Bundler",
              target: "ES2022",
              skipLibCheck: true,
              noEmit: true,
            },
            include: ["types.ts"],
          }),
          "runtime.mjs": `
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { defineNotification, pushOperations } from "@mrmeg/expo-platform/push";
import { createPushServer, inQuietHours } from "@mrmeg/expo-platform/push/server";
import { createWellKnownHandler } from "@mrmeg/expo-platform/links";
import { buildIcs } from "@mrmeg/expo-platform/calendar";

const require = createRequire(import.meta.url);
const plugin = require("@mrmeg/expo-platform/plugins");
assert.equal(plugin, plugin.withIosSceneLifecycle);
assert.equal(typeof plugin, "function");
const kind = defineNotification({ kind: "demo.notice", strings: { en: { title: "Demo", body: "Hello" } } });
assert.equal(pushOperations.length, 7);
const server = createPushServer({ adapter: { transaction() { throw new Error("unexpected DB call"); } }, kinds: [kind] });
assert.equal(server.notify.name, "push.notify");
assert.equal(inQuietHours(new Date(0), null), false);
assert.equal(createWellKnownHandler()(new Request("https://example.com/.well-known/assetlinks.json")).status, 404);
assert.match(buildIcs([{ uid: "smoke@example.com", title: "Demo", allDay: true, start: "2026-01-01" }]), /DTEND;VALUE=DATE:20260102/);
console.log("platform consumer: all five entry points load without optional peers");
`,
          "web.ts": 'import { createPushClient } from "@mrmeg/expo-platform/push"; console.log(createPushClient);',
          "build-web.ts": `
import assert from "node:assert/strict";
const result = await Bun.build({
  entrypoints: ["./web.ts"],
  conditions: ["browser", "react-native"],
  target: "browser",
  external: ["react"],
});
assert.equal(result.success, true);
assert.doesNotMatch(await result.outputs[0].text(), /expo-notifications|index\\.native/);
console.log("platform consumer: browser build excludes the native notification peer");
`,
          "types.ts": `
import { defineNotification, createPushClient } from "@mrmeg/expo-platform/push";
import { createPushServer, type NotifyInput } from "@mrmeg/expo-platform/push/server";
import { createWellKnownHandler } from "@mrmeg/expo-platform/links";
import { buildIcs, type CalendarEvent } from "@mrmeg/expo-platform/calendar";
import type { OpsAdapter } from "@mrmeg/ops/server";

type Data = { taskId: string };
const notice = defineNotification<Data>({
  kind: "task.completed",
  route: ({ taskId }) => "/tasks/" + taskId,
  strings: { en: { title: "Task completed", body: "{taskId}" } },
});
declare const adapter: OpsAdapter<unknown>;
const server = createPushServer({ adapter, kinds: [notice] });
const input: NotifyInput = { kind: notice.kind, to: "user-id", data: { taskId: "one" } };
server.notify.input.parse(input);
const event: CalendarEvent = { uid: "event@example.com", title: "Event", start: new Date() };
buildIcs([event]);
void createPushClient;
void createWellKnownHandler;
`,
        }),
        steps: [
          { kind: "assert-surface" },
          { kind: "run", command: "node", args: ["--conditions=react-native", "--conditions=browser", "runtime.mjs"], expectStdout: "platform consumer: all five entry points load without optional peers" },
          { kind: "run", command: "bun", args: ["runtime.mjs"], expectStdout: "platform consumer: all five entry points load without optional peers" },
          { kind: "run", command: "bun", args: ["build-web.ts"], expectStdout: "platform consumer: browser build excludes the native notification peer" },
          { kind: "run", command: "bun", args: ["x", "tsc", "-p", "tsconfig.json"] },
        ],
      },
    ],
  },

};

const packageNames = Object.keys(PACKAGES).sort();
const USAGE = "Usage: node scripts/check-package-consumer.mjs <analytics|email|lint|media|metro|ops|platform|purchases|ui> [--tarball <path>]";
const [packageName, ...options] = process.argv.slice(2);
const target = PACKAGES[packageName];

function exitWithUsage(message) {
  console.error(`check-package-consumer: ${message}`);
  console.error(USAGE);
  process.exit(1);
}

if (!target) {
  exitWithUsage(`unknown package "${packageName ?? ""}". Expected one of: ${packageNames.join(", ")}`);
}

/** The prebuilt tarball to test instead of building and packing one, if any. */
let providedTarball = null;
for (let index = 0; index < options.length; index += 1) {
  // `bun run pkg ui consumer-smoke -- --tarball x` forwards the `--` too.
  if (options[index] === "--") continue;
  if (options[index] === "--tarball" && options[index + 1]) {
    providedTarball = resolve(options[index + 1]);
    index += 1;
  } else {
    exitWithUsage(`unexpected argument "${options[index]}"`);
  }
}
if (providedTarball && !existsSync(providedTarball)) {
  exitWithUsage(`no tarball at ${providedTarball}`);
}

/**
 * A `blocked` check: the key's target is `null`, which takes a subpath back
 * out of a pattern that would match it, and the installed package refuses it.
 */
function assertBlockedExport(check, exportsMap, fixtureRoot) {
  if (!(check.key in exportsMap) || exportsMap[check.key] !== null) {
    throw new Error(`${check.entrypoint} must be blocked: exports[${JSON.stringify(check.key)}] is not null`);
  }
  let resolved;
  try {
    resolved = createRequire(join(fixtureRoot, "package.json")).resolve(check.entrypoint);
  } catch (error) {
    if (error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED") return;
    throw error;
  }
  throw new Error(`${check.entrypoint} is blocked in the export map but resolved to ${resolved}`);
}

/** Every declared export target and shipped doc must exist in the installed tree. */
async function assertInstalledPackageSurface(fixtureRoot) {
  const packageRoot = join(fixtureRoot, "node_modules", target.packageName);
  const manifestPath = join(packageRoot, "package.json");
  if (!existsSync(manifestPath)) {
    throw new Error(`The tested tarball did not install as ${target.packageName}: no ${manifestPath}`);
  }
  const manifest = await readJson(manifestPath);

  for (const check of target.exportChecks) {
    const exportValue = manifest.exports[check.key];
    if (check.blocked) {
      assertBlockedExport(check, manifest.exports, fixtureRoot);
      continue;
    }
    if (!exportValue) {
      throw new Error(`Missing package export map entry for ${check.entrypoint}`);
    }

    for (const exportTarget of resolveExportTargets(exportValue, check.wildcardReplacement)) {
      await assertFileExists(join(packageRoot, exportTarget), check.entrypoint);
    }
  }

  for (const doc of target.requiredDocs) {
    await assertFileExists(join(packageRoot, doc), doc);
  }
}

/**
 * Export the fixture for one platform. With `singletons`, the export writes
 * source maps and fails when a singleton package (`scripts/lib/bundleSingletons.mjs`)
 * was bundled from two copies, or when an expected package is missing — which
 * would mean the check looked at a bundle that never took the path it guards.
 */
async function exportFixture(step, fixture, fixtureRoot) {
  const outputDir = await mkdtemp(join(tmpdir(), `${fixture.prefix}${step.platform}-export-`));
  scratchDirs.push(outputDir);
  const args = ["expo", "export", "--platform", step.platform, "--output-dir", outputDir, "--no-minify"];
  if (step.singletons) args.push("--source-maps");
  run("bunx", args, { cwd: fixtureRoot });
  if (!step.singletons) return;

  const { maps, sources } = await readSourceMapSources(outputDir);
  if (maps === 0) throw new Error(`The ${step.platform} export wrote no source maps to check`);

  const bundled = bundledPackages(sources);
  const missing = step.singletons.expect.filter((name) => !bundled.has(name));
  if (missing.length > 0) {
    throw new Error(`The ${step.platform} bundle is missing ${missing.join(", ")}: the singleton check would prove nothing`);
  }

  const duplicates = findDuplicatePackages(sources);
  if (duplicates.length > 0) {
    throw new Error(
      [
        `The ${step.platform} bundle carries more than one copy of:`,
        ...duplicates.map(({ name, roots }) => `  ${name}: ${roots.join(", ")}`),
        "Two copies of a Radix module break its React context and Slottable identity",
        "(the web AlertDialog React.Children.only crash). Align the versions the package's",
        "dependencies pin so a consumer install resolves one copy.",
      ].join("\n"),
    );
  }
  console.log(`${step.platform} bundle: one copy of every singleton package (${bundled.size} packages bundled)`);
}

const root = process.cwd();
const fixtureRoots = [];
/** Temporary pack and export directories, removed on exit. */
const scratchDirs = [];
/**
 * Builds and packs a workspace package once (`scripts/lib/packageConsumer.mjs`);
 * the package under test is the provided tarball when `--tarball` named one.
 */
const packWorkspacePackage = createPackager({
  root,
  scratchDirs,
  provided: providedTarball ? new Map([[target.dir, providedTarball]]) : undefined,
});

try {
  const manifest = await readJson(join(root, target.dir, "package.json"));
  const rootPackage = await readJson(join(root, "package.json"));
  const tarball = await packWorkspacePackage(target.dir);
  console.log(`Consumer smoke for ${target.packageName} against ${tarball}`);

  const peerDependencies = Object.fromEntries(
    Object.keys(manifest.peerDependencies ?? {}).map((name) => [
      name,
      dependencyVersion(name, rootPackage, manifest),
    ])
  );

  for (const fixture of target.fixtures) {
    const fixtureRoot = await mkdtemp(join(tmpdir(), fixture.prefix));
    fixtureRoots.push(fixtureRoot);

    /** @type {Record<string, string>} */
    const extraTarballs = {};
    for (const [name, dir] of Object.entries(fixture.extraPackages ?? {})) {
      extraTarballs[name] = await packWorkspacePackage(dir);
    }

    await writeFiles(fixtureRoot, fixture.files({ tarball, extraTarballs, rootPackage, manifest, peerDependencies }));

    bunInstallWithRetry(fixture.install, fixtureRoot);

    for (const step of fixture.steps) {
      if (step.kind === "assert-surface") {
        await assertInstalledPackageSurface(fixtureRoot);
      } else if (step.kind === "run") {
        runStep(step, fixtureRoot);
      } else if (step.kind === "expo-export") {
        await exportFixture(step, fixture, fixtureRoot);
      } else {
        throw new Error(`Unknown consumer smoke step: ${JSON.stringify(step)}`);
      }
    }
  }
  console.log(`${target.packageName} consumer smoke passed`);
} finally {
  // A provided tarball belongs to the caller (the release flow publishes it next).
  for (const dir of [...scratchDirs, ...fixtureRoots]) {
    await rm(dir, { recursive: true, force: true });
  }
}
