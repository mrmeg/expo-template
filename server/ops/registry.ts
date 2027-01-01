/**
 * Every operation the server serves, its effects and its undo guards: one list,
 * read by the runtime (`server/ops/runtime.ts`), the `/api/ops` route, web
 * loaders and the assistant tool list.
 *
 * `bun run generate operation <domain.verb>` adds its import above the first
 * marker and its implementation above the second. Keep both markers.
 */
import { analyticsTrack } from "@/server/analytics/track";
import { speechOperations } from "@/server/speech";
import { tasksEffects, tasksOperations, tasksVersions } from "@/server/tasks";

import type { Tx } from "./ops";
// generate:operation-imports

export const operations = [
  ...speechOperations,
  ...tasksOperations,
  // generate:operations
];

export const effects = [analyticsTrack, ...tasksEffects];

export const versions: { readonly [resource: string]: (db: Tx, id: string) => Promise<number | null> } = {
  ...tasksVersions,
};
