/**
 * Every event the app counts, by who sends it. One name lives in one map, so an
 * action is counted once whichever surface made it.
 *
 * - `ServerEvents`: what happened to the data. Operation handlers emit them with
 *   `track` (`server/analytics/track.ts`), which adds the caller's user id and
 *   `surface`, so a task completed in the app, by an assistant or from a widget
 *   is the same event.
 * - `ClientEvents`: what only the screen knows, views and interactions. The
 *   client's `track` (`client/lib/analytics`) accepts these names alone.
 *
 * Names are lowercase snake case, `object_verb` in the past tense. Properties
 * are ids and enums, never what a person typed. Both maps are `type` aliases:
 * the trackers' `Record<string, ...>` constraint refuses an interface.
 */

export type ServerEvents = {
  task_created: { task_id: string };
  task_completed: { task_id: string };
  task_reopened: { task_id: string };
  task_removed: { task_id: string };
};

/** Screens that report themselves. Named for the screen, not its address, which can change. */
export type ScreenName = "tasks";

export type ClientEvents = {
  screen_viewed: { screen: ScreenName };
  /** Undo in a toast. The server sees only the operation that undid it. */
  undo_pressed: { screen: ScreenName };
};

export type AppEvents = ServerEvents & ClientEvents;
