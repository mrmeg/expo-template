/**
 * `app.config`: the one public read an app makes at start. Every runtime
 * implements it, from the package's own tables: the feature flags evaluated
 * for the caller, and the minimum app version and update link for the
 * caller's platform (`X-App-Platform`).
 *
 * The HTTP adapter never refuses it with `update_required`, so an app below
 * the minimum can still learn where to update.
 */
import * as z from "zod";

import { defineOperation } from "./operation";

export const appConfig = defineOperation({
  name: "app.config",
  title: "App configuration",
  kind: "read",
  openWorld: false,
  access: "public",
  input: z.object({}),
  output: z.object({
    /** Every flag, on or off for this caller. A signed-out caller gets off for `percent` and `users` flags. */
    flags: z.record(z.string(), z.boolean()),
    /** The lowest version allowed on the caller's platform, null when none is set (or no platform was sent). */
    minimumVersion: z.string().nullable(),
    /** Where the caller's platform updates the app (a store page), null when none is set. */
    updateUrl: z.string().nullable(),
  }),
});

export type AppConfig = z.output<typeof appConfig.output>;
