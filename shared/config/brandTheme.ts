import type { ColorOverrides, ShapeOverrides } from "@mrmeg/expo-ui/state";

/**
 * The app's own design, over the kit's: the one file the app and its emails share.
 *
 * Readers: the looks and the first render (`client/features/app/appStyleStore.ts`),
 * the server's HTML (`app/+html.tsx`) and every email (`server/email/brand.ts`).
 * Spacing is the kit's own scale (`@mrmeg/expo-ui/constants/spacing`), which
 * email reads too, and email's type sizes are held to the kit's by a test.
 * Keep it plain data: a server loads it with no React Native.
 */

/**
 * Empty until the app has colors, which leaves the kit's near-black main button
 * and teal accent.
 *
 * `bun run init --primary "#8A3B12"` writes this from the color of the main
 * button, with the dark theme's and the link color worked out so text stays
 * readable. Everything else the kit names (`packages/ui/src/constants/colors.ts`)
 * can be set here too. An email nudges a text color that would not read in an inbox.
 */
export const brandColors: ColorOverrides = {};

/** Corners: `{ button: { borderRadius: 22 }, card: { borderRadius: 20 } }`. */
export const brandShape: ShapeOverrides = {};

/**
 * The family names of faces the app loads (`setFonts`, `useResources`), so email
 * asks for them first. A reader without the face sees the system's.
 */
export const brandFonts: { sans?: string; heading?: string; mono?: string } = {};
