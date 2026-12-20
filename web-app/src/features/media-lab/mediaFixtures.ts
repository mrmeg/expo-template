/**
 * Web Media Lab fixture corpus: wires Vite `?url` asset imports onto the shared
 * manifest in `client/logic/showcase/mediaFixtures.ts`.
 */
import alphaImg from '@/assets/media/alpha.png?url'
import landscapeImg from '@/assets/media/landscape.jpg?url'
import landscapeVid from '@/assets/media/landscape.mp4?url'
import portraitImg from '@/assets/media/portrait.jpg?url'
import portraitVid from '@/assets/media/portrait.mp4?url'
import squareImg from '@/assets/media/square.jpg?url'
import toneAudio from '@/assets/media/tone.m4a?url'
import {
  buildMediaFixtures,
  filterFixturesOfKind,
  type FixtureKind,
  type MediaFixture as GenericMediaFixture,
} from '@/client/logic/showcase/mediaFixtures'

export {
  FIXTURE_CATEGORIES,
  FIXTURE_KINDS,
  FIXTURE_SURFACES,
  FIXTURE_TIERS,
  GENERATED_URL_PREFIX,
  OBSERVED_VALUES,
  type FixtureCategory,
  type FixtureKind,
  type FixtureTier,
  type Observed,
  type Surface,
} from '@/client/logic/showcase/mediaFixtures'

export type MediaFixture = GenericMediaFixture<string>

export const CORE_ASSETS = {
  landscapeImg,
  portraitImg,
  squareImg,
  alphaImg,
  landscapeVid,
  portraitVid,
  toneAudio,
} as const

export const MEDIA_FIXTURES: MediaFixture[] = buildMediaFixtures<string>(CORE_ASSETS)

export const fixturesOfKind = (kind: FixtureKind): MediaFixture[] =>
  filterFixturesOfKind(MEDIA_FIXTURES, kind)

export function resolveFixtureUri(fixture: MediaFixture): string {
  return fixture.source
}
