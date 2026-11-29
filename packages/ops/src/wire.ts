/**
 * Shapes shared by the server, the HTTP transport and the client. Imports nothing.
 */

export const AWAITING_CONFIRMATION_MESSAGE = "Waiting for you to approve this in the app.";

/** A call from outside the app that is stored until the user approves it in the app. Not an error. */
export interface AwaitingConfirmation {
  readonly "~ops": "awaiting_confirmation";
  readonly journalId: string;
  readonly message: string;
}

export function awaitingConfirmation(journalId: string, message = AWAITING_CONFIRMATION_MESSAGE): AwaitingConfirmation {
  return { "~ops": "awaiting_confirmation", journalId, message };
}

export function isAwaitingConfirmation(value: unknown): value is AwaitingConfirmation {
  return (
    typeof value === "object" && value !== null && (value as { "~ops"?: unknown })["~ops"] === "awaiting_confirmation"
  );
}

/** A stored call waiting for approval, as the app lists it. */
export interface PendingConfirmation {
  readonly journalId: string;
  readonly operation: string;
  readonly title: string;
  readonly input: unknown;
  readonly surface: string;
  readonly createdAt: string;
  readonly expiresAt: string;
}

export const DEFAULT_BASE_PATH = "/api/ops";

export const HEADERS = {
  idempotencyKey: "Idempotency-Key",
  appVersion: "X-App-Version",
  platform: "X-App-Platform",
  /** Set on a response replayed from the journal. */
  replayed: "Idempotent-Replayed",
} as const;

/** Body of a 200. */
export interface DoneBody<T = unknown> {
  readonly data: T;
  readonly journalId: string | null;
}

/** Body of a 202. */
export interface AwaitingBody {
  readonly status: "awaiting_confirmation";
  readonly journalId: string;
  readonly message: string;
}

/** Body of every refusal. */
export interface ErrorBody {
  readonly error: { readonly code: string; readonly message: string; readonly details?: unknown };
}

/** Reserved routes under the base path; operation names (`domain.verb`) never start with `_`. */
export const ROUTES = {
  undo: "_undo",
  approve: "_approve",
  decline: "_decline",
  pending: "_pending",
} as const;

/** Idempotency keys: 1 to 200 visible ASCII characters. */
export const IDEMPOTENCY_KEY = /^[\x21-\x7e]{1,200}$/;
