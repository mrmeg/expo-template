/**
 * The Tasks screen's pure parts: what it asks for, draft validation from the
 * definition's own input schema, the optimistic patch for complete and reopen,
 * and which state to show. No React, no Expo, no TanStack
 * (`ops/client-logic-imports`), so plain tests cover them.
 */
import type { InputOf, OutputOf } from "@mrmeg/ops";

import { createTask, tasksBoard } from "@/core/tasks/operations";

export type TasksBoard = OutputOf<typeof tasksBoard>;
export type TaskRowView = TasksBoard["open"]["tasks"][number];

/** The board's input: one cache key, `["tasks.board", {}]`, for the loader and the screen. */
export const BOARD_INPUT: InputOf<typeof tasksBoard> = {};

/** The React Query key of the board, as `opQuery` builds it. */
export const BOARD_QUERY_KEY = [tasksBoard.name, BOARD_INPUT] as const;

export type DraftResult =
  | { readonly ok: true; readonly input: InputOf<typeof createTask> }
  | { readonly ok: false; readonly reason: "empty" | "too_long" };

/** A new task's title, checked by `tasks.create`'s own input schema before any request. */
export function validateTaskDraft(title: string): DraftResult {
  const parsed = createTask.input.safeParse({ title });
  if (parsed.success) return { ok: true, input: { title: parsed.data.title } };
  return { ok: false, reason: title.trim().length === 0 ? "empty" : "too_long" };
}

/**
 * The board with one task moved to done (`doneAt` set) or back to open
 * (`doneAt` null), counts adjusted: what the screen shows while the write is
 * in flight. A task not on the board, or already where it is going, leaves
 * the board as it was.
 */
export function withTaskDone(board: TasksBoard, id: string, doneAt: string | null): TasksBoard {
  const from = doneAt === null ? board.done : board.open;
  const to = doneAt === null ? board.open : board.done;
  const task = from.tasks.find((row) => row.id === id);
  if (!task) return board;
  const moved = { ...task, doneAt };
  const nextFrom = { count: Math.max(0, from.count - 1), tasks: from.tasks.filter((row) => row.id !== id) };
  // Open tasks read oldest first, so a reopened one goes to the end; done ones newest first.
  const nextTo = {
    count: to.count + 1,
    tasks: doneAt === null ? [...to.tasks, moved] : [moved, ...to.tasks],
  };
  return doneAt === null ? { open: nextTo, done: nextFrom } : { open: nextFrom, done: nextTo };
}

/** The board with one task's version raised, as the server does on every change. */
export function withNextVersion(board: TasksBoard, id: string): TasksBoard {
  const section = (part: TasksBoard["open"]) => ({
    ...part,
    tasks: part.tasks.map((task) => (task.id === id ? { ...task, version: task.version + 1 } : task)),
  });
  return { open: section(board.open), done: section(board.done) };
}

/** The board without one task (an optimistic remove). */
export function withoutTask(board: TasksBoard, id: string): TasksBoard {
  const drop = (section: TasksBoard["open"]) =>
    section.tasks.some((row) => row.id === id)
      ? { count: Math.max(0, section.count - 1), tasks: section.tasks.filter((row) => row.id !== id) }
      : section;
  return { open: drop(board.open), done: drop(board.done) };
}

export type TasksView =
  | { readonly kind: "loading" }
  /** The server has no `DATABASE_URL`. */
  | { readonly kind: "not_configured" }
  /** Tasks need a signed-in user and this build has no auth provider. */
  | { readonly kind: "sign_in_unavailable" }
  | { readonly kind: "signed_out" }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "board"; readonly board: TasksBoard };

export interface TasksViewInput {
  /** Whether this build has an auth provider (Cognito or Clerk). */
  readonly authConfigured: boolean;
  /** The session as the client knows it; null before it is known (and on the server). */
  readonly session: "signed_in" | "signed_out" | null;
  readonly board: TasksBoard | undefined;
  /** The refusal of the board read that counts, if it failed. */
  readonly refusal: { readonly code: string; readonly message: string } | null;
}

/**
 * Which state the screen shows, in order: no database, then no way to sign
 * in, then signed out, then the board. Until the server has answered, it is
 * loading, so a signed-out visitor on a server with no database ends on
 * "not configured", not on "sign in".
 */
export function tasksView({ authConfigured, session, board, refusal }: TasksViewInput): TasksView {
  if (refusal?.code === "not_configured") return { kind: "not_configured" };
  if (refusal?.code === "unauthenticated") return authConfigured ? { kind: "signed_out" } : { kind: "sign_in_unavailable" };
  // A board still cached from before signing out is not shown.
  if (authConfigured && session === "signed_out" && board) return { kind: "signed_out" };
  if (board) return { kind: "board", board };
  if (refusal) return { kind: "error", message: refusal.message };
  return { kind: "loading" };
}
