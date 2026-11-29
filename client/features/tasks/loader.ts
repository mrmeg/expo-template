import { setResponseHeaders } from "expo-server";
import type { LoaderFunction } from "expo-router/server";

import { tasksBoard } from "@/core/tasks/operations";
import { BOARD_INPUT, type TasksBoard } from "@/client/logic/tasks/board";
import type { LoadedOperation } from "@/server/ops/loader";

export type TasksLoaderData = LoadedOperation<TasksBoard>;

/**
 * The Tasks page's data on web: `tasks.board`, run in-process on the server for
 * each page request, through the same runtime, definition and checks as
 * `/api/ops/tasks.board` (`server/ops/loader.ts`). The screen seeds the query
 * cache key `["tasks.board", {}]` with it, so the first HTML carries the rows
 * and hydration reuses them without a request.
 *
 * The route declares it itself (`export const loader = tasksLoader` in
 * `app/(main)/(demos)/tasks.tsx`): the export's loader detection ignores
 * specifier re-exports (`server/__tests__/loaderExportShape.test.ts`). The
 * server module loads inside the body, so the export strips it from the
 * client bundle.
 */
export const tasksLoader: LoaderFunction<TasksLoaderData> = async (request) => {
  try {
    // Per user, and never stored: the answer depends on who asks.
    setResponseHeaders({ "Cache-Control": "private, no-store" });
  } catch {
    // No active Expo Server request scope in unit tests or direct calls.
  }
  const { loadOperation } = await import("@/server/ops/loader");
  return loadOperation(request, tasksBoard, BOARD_INPUT);
};
