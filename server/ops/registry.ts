/**
 * Every operation the server serves, its effects and its undo guards: one list,
 * read by the runtime (`server/ops/runtime.ts`), the `/api/ops` route, web
 * loaders and the assistant tool list.
 *
 * `bun run generate operation <domain.verb>` adds its import above the first
 * marker and its implementation above the second. Keep both markers.
 */
import { tasksEffects, tasksOperations, tasksVersions } from "@/server/tasks";

import type { Tx } from "./ops";
// generate:operation-imports

export const operations = [
  ...tasksOperations,
  // generate:operations
];

export const effects = [...tasksEffects];

export const versions: { readonly [resource: string]: (db: Tx, id: string) => Promise<number | null> } = {
  ...tasksVersions,
};
