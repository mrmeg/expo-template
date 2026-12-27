import type { ColorOverrides } from "@mrmeg/expo-ui/state";

/**
 * The app's own colors, over the kit's. Empty until the app has some, which
 * leaves the kit's near-black main button and teal accent.
 *
 * `bun run init --primary "#8A3B12"` writes this from the color of the main
 * button, with the dark theme's and the link color worked out so text stays
 * readable. Everything else the kit names (`packages/ui/src/constants/colors.ts`)
 * can be set here too.
 *
 * One file, three readers: the base looks and the first render
 * (`client/features/app/appStyleStore.ts`) and the server's HTML
 * (`app/+html.tsx`).
 */
export const brandColors: ColorOverrides = {};
