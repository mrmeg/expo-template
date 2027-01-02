import type { ConfigContext, ExpoConfig } from "expo/config";
import { getAppIdentity } from "./app.identity";

const withAndroidLaunchLink = require("./plugins/withAndroidLaunchLink");
const withNativeBuildSettings = require("./plugins/withNativeBuildSettings");

function resolveBuildNodeHeapMb(): string {
  const configuredHeapMb = process.env.EXPO_BUILD_NODE_HEAP_MB?.trim();

  if (configuredHeapMb && /^\d+$/.test(configuredHeapMb)) {
    return configuredHeapMb;
  }

  return "32768";
}

function readOptionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();

  return value || undefined;
}

function readSentryNativeUploadConfig(): { organization: string; project: string } | null {
  const authToken = readOptionalEnv("SENTRY_AUTH_TOKEN");
  const organization = readOptionalEnv("SENTRY_ORG");
  const project = readOptionalEnv("SENTRY_PROJECT");

  if (!authToken || !organization || !project) {
    return null;
  }

  return { organization, project };
}

function basePlugins({ push }: { push: boolean }): NonNullable<ExpoConfig["plugins"]> {
  const plugins: NonNullable<ExpoConfig["plugins"]> = [
    [
      "expo-router",
      {
        origin: "",
        asyncRoutes: { web: "production" },
      },
    ],
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#FFFFFF",
        // Each scheme launches on its own background (`background` /
        // `surfaceSunken` from the package palette) with the matching mark.
        dark: {
          image: "./assets/images/splash-icon-dark.png",
          backgroundColor: "#0A0A0A",
        },
      },
    ],
    [
      "expo-video",
      {
        supportsBackgroundPlayback: true,
        supportsPictureInPicture: true,
      },
    ],
    "expo-font",
    "expo-image",
    "expo-web-browser",
    "expo-localization",
    "expo-secure-store",
  ];

  // Push is off without an EAS project (client/lib/push), and its plugin adds the
  // push entitlement, which an iOS device build cannot be signed with until the
  // app id has that capability. So it comes with the project, not before.
  if (push) plugins.push("expo-notifications");

  // Sentry's config plugins inject sentry-cli into native build phases for
  // debug-symbol and source-map upload. We only register them when the upload
  // credentials are present so the template builds clean before Sentry is
  // configured. Runtime tracking (client/lib/sentry.ts) is gated separately on
  // EXPO_PUBLIC_SENTRY_DSN and works without these plugins.
  const sentryNativeUpload = readSentryNativeUploadConfig();

  if (sentryNativeUpload) {
    plugins.push("@sentry/react-native");
    plugins.push([
      "@sentry/react-native/expo",
      {
        organization: sentryNativeUpload.organization,
        project: sentryNativeUpload.project,
      },
    ]);
  }

  return plugins;
}

export default function appConfig(_: ConfigContext): ExpoConfig {
  const identity = getAppIdentity();
  const buildNodeHeapMb = resolveBuildNodeHeapMb();
  const buildNodeOptions = `--max-old-space-size=${buildNodeHeapMb}`;
  const easProjectId = readOptionalEnv("EAS_PROJECT_ID");
  // Without Firebase's file an Android build gets no push token.
  const googleServicesFile = readOptionalEnv("GOOGLE_SERVICES_JSON");

  let config: ExpoConfig = {
    name: identity.name,
    slug: identity.slug,
    version: "0.0.1",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: identity.scheme,
    userInterfaceStyle: "automatic",
    ios: {
      supportsTablet: true,
      bundleIdentifier: identity.iosBundleIdentifier,
      // iOS 18 icon appearances: the light icon is the full mark on its dark
      // tile, dark drops the tile (iOS supplies it), tinted is grayscale for
      // the system to tint. All three render from assets/brand/ via
      // `bun run brand:assets`.
      icon: {
        light: "./assets/images/icon.png",
        dark: "./assets/images/icon-dark.png",
        tinted: "./assets/images/icon-tinted.png",
      },
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/images/adaptive-icon.png",
        monochromeImage: "./assets/images/adaptive-icon-monochrome.png",
        backgroundColor: "#0A0A0A",
      },
      package: identity.androidPackage,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
    web: {
      bundler: "metro",
      output: "server",
      favicon: "./assets/images/favicon.png",
    },
    plugins: basePlugins({ push: Boolean(easProjectId) }),
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
      // Web production exports only: shared dependencies are grouped by the
      // async routes that need them (`__shared-*` chunks) instead of hoisted
      // into one eager `__common` chunk. See docs/bundle-analysis.md, Granular
      // chunking.
      chunking: { mode: "granular" },
    },
    extra: {
      buildNodeHeapMb,
      // Surface the active scheme on `Constants.expoConfig.extra.appScheme`
      // for any code path that prefers ExpoConfig over EXPO_PUBLIC_* env.
      appScheme: identity.scheme,
    },
  };

  // EAS Update stays inert until the template is linked to an EAS project.
  // `eas init` writes the project id; export it as EAS_PROJECT_ID (or set it in
  // EAS environment variables) to switch OTA updates on. Without it we omit
  // `extra.eas`, `updates`, and `runtimeVersion` entirely so `expo config` and
  // local builds keep working on a blank `.env`.
  if (easProjectId) {
    config.extra = {
      ...config.extra,
      eas: { projectId: easProjectId },
    };
    config.updates = {
      url: `https://u.expo.dev/${easProjectId}`,
    };
    // Fingerprint policy keeps the runtime version tied to the native
    // dependency graph, so an OTA update can never land on an incompatible
    // build. It requires expo-updates, which is installed.
    config.runtimeVersion = { policy: "fingerprint" };
  }

  config = withAndroidLaunchLink(config);

  config = withNativeBuildSettings(config, {
    iosNodeOptions: buildNodeOptions,
    androidNodeArgs: ["node", buildNodeOptions],
  });

  return config;
}
