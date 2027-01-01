/**
 * The files that let a web address open the installed app:
 * `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`.
 * Each answers 404 until its variable is set, so a blank `.env` claims nothing:
 *
 * - `APPLE_TEAM_ID`: the ten-character Apple team id.
 * - `ANDROID_CERT_SHA256`: the signing certificate's SHA-256 fingerprint; several
 *   are separated by commas (Play's app-signing key and the upload key).
 *
 * The app ids come from `app.identity.js`. The native side is the app's own:
 * `ios.associatedDomains` and an Android `intentFilters` entry with `autoVerify`.
 */
import { createWellKnownHandler } from "@mrmeg/expo-platform/links";

import { getAppIdentity } from "@/app.identity";

type Env = Record<string, string | undefined>;

export function createAppWellKnownHandler(env: Env = process.env): (request: Request) => Response {
  const identity = getAppIdentity();
  const teamId = env.APPLE_TEAM_ID?.trim();
  const fingerprints = (env.ANDROID_CERT_SHA256 ?? "").split(",").map((value) => value.trim()).filter(Boolean);
  return createWellKnownHandler({
    ios: teamId
      ? { teamId, bundleId: identity.iosBundleIdentifier, paths: [{ path: "/api/*", exclude: true }, "/*"] }
      : undefined,
    android: fingerprints.length > 0
      ? { packageName: identity.androidPackage, sha256Fingerprints: fingerprints }
      : undefined,
  });
}

export const handleWellKnownRequest = createAppWellKnownHandler();
