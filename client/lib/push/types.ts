/**
 * What the person has said about notifications on this device:
 * `unavailable` on web and in a build with no EAS project, `ask` before the
 * system's question, `blocked` once only the system's settings can change it,
 * `unregistered` when the phone may notify but the server could not be told.
 */
export type PushPermission = "unavailable" | "ask" | "blocked" | "unregistered" | "granted";
