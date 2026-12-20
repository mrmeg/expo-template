/**
 * The Media Lab corpus: wires Expo's `require()`d core assets onto the shared
 * manifest in `client/logic/showcase/mediaFixtures.ts` and resolves generated
 * paths against the app's API origin.
 */
import Constants from "expo-constants";

import { resolveApiOrigin } from "@/client/lib/api/apiOrigin";
import {
  buildMediaFixtures,
  filterFixturesOfKind,
  type FixtureKind,
  type MediaFixture,
} from "@/client/logic/showcase/mediaFixtures";

export {
  FIXTURE_CATEGORIES,
  FIXTURE_KINDS,
  FIXTURE_SURFACES,
  FIXTURE_TIERS,
  GENERATED_URL_PREFIX,
  OBSERVED_VALUES,
  type CoreFixtureAssets,
  type FixtureCategory,
  type FixtureKind,
  type FixtureTier,
  type MediaFixture,
  type Observed,
  type Surface,
} from "@/client/logic/showcase/mediaFixtures";

/** The manifest, with Expo's bundled core assets and merged observations. */
export const MEDIA_FIXTURES: MediaFixture[] = buildMediaFixtures<number | string>({
  landscapeImg: require("@/assets/media/landscape.jpg"),
  portraitImg: require("@/assets/media/portrait.jpg"),
  squareImg: require("@/assets/media/square.jpg"),
  alphaImg: require("@/assets/media/alpha.png"),
  landscapeVid: require("@/assets/media/landscape.mp4"),
  portraitVid: require("@/assets/media/portrait.mp4"),
  toneAudio: require("@/assets/media/tone.m4a"),
});

export const fixturesOfKind = (kind: FixtureKind): MediaFixture[] =>
  filterFixturesOfKind(MEDIA_FIXTURES, kind);

// ---------------------------------------------------------------------------
// Source resolution
// ---------------------------------------------------------------------------

/**
 * The origin generated fixtures are served from: `""` on web (same-origin
 * relative paths), the API origin on native (`EXPO_PUBLIC_API_URL`, or the
 * dev server's `hostUri` in development, the same rule as `describeApiBaseUrl`),
 * and `null` when a native release build has no origin.
 */
function generatedOrigin(): string | null {
  const target = resolveApiOrigin();
  switch (target.kind) {
  case "same-origin":
    return "";
  case "configured":
    return target.origin;
  case "dev-server": {
    const hostUri = Constants.expoConfig?.hostUri;
    return hostUri ? `http://${hostUri}` : "http://localhost:8081";
  }
  case "unconfigured":
    return null;
  }
}

/**
 * The value to hand a media component for this fixture.
 *
 * Core fixtures (a `require()` number, or an inline data URI) and remote URLs
 * pass through. Generated paths resolve against the app origin; `null` means
 * native has no origin to load them from, which the lab shows as `no origin`.
 */
export function resolveFixtureUri(fixture: MediaFixture): string | number | null {
  if (fixture.tier !== "generated" || typeof fixture.source === "number") return fixture.source;
  const origin = generatedOrigin();
  return origin === null ? null : `${origin}${fixture.source}`;
}
