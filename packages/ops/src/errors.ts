/**
 * Refusals. A refusal is an expected "no" with a code the caller can branch on
 * and one plain sentence saying what to do next. Anything else that goes
 * wrong is `internal`: the caller gets a reference id, the log gets the detail.
 *
 * This file is shared by the server and the client, so it imports nothing.
 */

/** Built-in refusals: their HTTP status and default sentence. */
export const BUILTIN_REFUSALS = {
  unauthenticated: { status: 401, message: "Sign in, then try again." },
  forbidden: { status: 403, message: "You don't have access to this. Ask the owner to share it with you." },
  invalid_input: { status: 400, message: "Some details aren't valid. Correct them and try again." },
  not_found: { status: 404, message: "That no longer exists. Refresh and try again." },
  conflict: { status: 409, message: "This changed since you last saw it. Refresh and try again." },
  rate_limited: { status: 429, message: "Too many requests. Wait a minute, then try again." },
  /** The app's version is below the minimum set for its platform (`app.config` says which, and where to update). */
  update_required: { status: 426, message: "This version of the app is no longer supported. Update to continue." },
  busy: { status: 503, message: "The service is busy right now. Try again in a moment." },
  internal: {
    status: 500,
    message: "Something went wrong on our side. Try again, and contact support with the reference if it keeps happening.",
  },
} as const;

export type BuiltinCode = keyof typeof BUILTIN_REFUSALS;

/** Raised only by the client, never sent by a server: the request never got an answer. */
export const UNREACHABLE = "unreachable" as const;
export const UNREACHABLE_MESSAGE = "Couldn't reach the server. Check your connection and try again.";

/** Built-in codes a handler may raise itself (the rest are raised by the runtime). */
export type HandlerBuiltinCode = "forbidden" | "invalid_input" | "rate_limited";

/** Status for a refusal a definition declares (`errors`): the request was understood and refused. */
export const DECLARED_REFUSAL_STATUS = 422;

export function isBuiltinCode(code: string): code is BuiltinCode {
  return Object.prototype.hasOwnProperty.call(BUILTIN_REFUSALS, code);
}

export function statusForCode(code: string): number {
  return isBuiltinCode(code) ? BUILTIN_REFUSALS[code].status : DECLARED_REFUSAL_STATUS;
}

export class OpError<Code extends string = string> extends Error {
  readonly code: Code;
  readonly details: unknown;

  constructor(code: Code, details?: unknown, message?: string) {
    super(message ?? (isBuiltinCode(code) ? BUILTIN_REFUSALS[code].message : code));
    this.name = "OpError";
    this.code = code;
    this.details = details;
  }

  /** The wire shape: `{ code, message, details? }`. */
  toJSON(): { code: Code; message: string; details?: unknown } {
    return this.details === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, details: this.details };
  }
}

/**
 * True for an `OpError`, including one from a second copy of this module (a
 * package loaded from both `src` and `dist`), where `instanceof` fails.
 */
export function isOpError(error: unknown): error is OpError {
  if (error instanceof OpError) return true;
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "OpError" &&
    typeof (error as { code?: unknown }).code === "string"
  );
}
