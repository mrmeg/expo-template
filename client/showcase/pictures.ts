/**
 * The gallery's sample pictures, with what each one shows.
 *
 * `scripts/build-showcase-pictures.mjs` draws them (`bun run showcase:pictures`).
 * The Media Lab does not use them: its test patterns (`mediaFixtures.ts`) are
 * for checking fit, crop and orientation.
 */

export interface SamplePicture {
  source: number;
  /** The path as an app would write it, for code snippets. */
  path: string;
  fileName: string;
  alt: string;
}

const picture = (name: string, source: number, alt: string): SamplePicture => ({
  source,
  path: `@/assets/showcase/${name}.jpg`,
  fileName: `${name}.jpg`,
  alt,
});

/** The scenes by name. Landscape is 16:9, portrait 9:16. */
export const PICTURES = {
  /** Landscape. The sky and the water differ, so a crop to either is plain to see. */
  lake: picture("lake", require("@/assets/showcase/lake.jpg"), "Sunset over a lake, with hills behind it and pines on the shore"),
  /** Landscape, bright. */
  coast: picture("coast", require("@/assets/showcase/coast.jpg"), "Sandy bay with a sailboat and a lighthouse on the headland"),
  /** Landscape, dark. */
  city: picture("city", require("@/assets/showcase/city.jpg"), "City skyline and bridge over a river at night"),
  /** Portrait. */
  forest: picture("forest", require("@/assets/showcase/forest.jpg"), "Pine forest in morning mist"),
  /** Portrait, dark at both ends. */
  peaks: picture("peaks", require("@/assets/showcase/peaks.jpg"), "Snowy mountain under the stars, with a lit tent below"),
  /** Square. */
  dunes: picture("dunes", require("@/assets/showcase/dunes.jpg"), "Sand dunes under a midday sun"),
} satisfies Record<string, SamplePicture>;
