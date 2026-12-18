/**
 * The Tasks page's data for a server render: `tasks.board`, run in-process
 * through the same runtime, definition and checks as `/api/ops/tasks.board`
 * (`server/ops/loader.ts`). The page seeds the query cache with it, so the
 * first HTML carries the rows and hydration reuses them without a request.
 *
 * In the browser (a navigation from another page) there is nothing to run
 * in-process: the loader answers `null` and the page reads the board through
 * `/api/ops` with the visitor's token, as the native apps do.
 *
 * This is the shape of every in-process loader: the server branch imports
 * `server/` inside its body, and the build drops that branch, and the import
 * with it, from the browser's bundle.
 */
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest, setResponseHeader } from '@tanstack/react-start/server'

import { BOARD_INPUT, type TasksBoard } from '@/client/logic/tasks/board'
import { tasksBoard } from '@/core/tasks/operations'
import type { LoadedOperation } from '@/server/ops/loader'

export type TasksLoaderData = LoadedOperation<TasksBoard> | null

export const loadTasksBoard = createIsomorphicFn()
  .server(async (): Promise<TasksLoaderData> => {
    // Per visitor, and never stored: the answer depends on who asks.
    setResponseHeader('Cache-Control', 'private, no-store')
    const { loadOperation } = await import('@/server/ops/loader')
    return loadOperation(getRequest(), tasksBoard, BOARD_INPUT)
  })
  .client(async (): Promise<TasksLoaderData> => null)
