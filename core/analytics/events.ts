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

/**
 * `ClientEvents`' names at run time: all the public ingest route takes, beside
 * the package's own `$` events, so nobody can post a `ServerEvents` name there.
 * A name missing here does not compile.
 */
export const CLIENT_EVENT_NAMES: readonly string[] = Object.keys({
  screen_viewed: true,
  undo_pressed: true,
} satisfies Record<keyof ClientEvents, true>);

/**
 * The `error` of the ingest route's 404 when the server has no database. Only
 * this turns a tracker off; a 404 from anything else (a proxy, a deployment
 * without the route) is tried again.
 */
export const ANALYTICS_NOT_CONFIGURED = "analytics_not_configured";

export type AppEvents = ServerEvents & ClientEvents;
