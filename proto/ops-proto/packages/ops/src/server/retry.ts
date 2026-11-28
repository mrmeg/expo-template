/**
 * Retry of a whole SERIALIZABLE transaction, as FieldNest's `server/data/retry.ts`.
 * Postgres aborts the loser of a conflict with 40001 (or 40P01 for a
 * deadlock), sometimes only at COMMIT, so the attempt is the whole
 * `transaction()` call. Rerunning the handler is safe because it has no
 * external effects: those go through the outbox or an action.
 */
import { OpError } from "../errors.ts";

export const MAX_ATTEMPTS = 5;
const BASE_DELAY_MS = 10;
const MAX_DELAY_MS = 250;
const MAX_CAUSE_DEPTH = 8;

export interface RetryOptions {
  maxAttempts?: number;
  /** Replaced in tests so a retry costs no time. */
  sleep?: (ms: number) => Promise<void>;
  /** Replaced in tests; returns a number in [0, 1). */
  random?: () => number;
  /** Called before each retry. */
  onRetry?: (attempt: number, error: unknown) => void;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The SQLSTATE of a Postgres error. ORMs wrap driver errors, so this walks `cause`. */
export function pgErrorCode(error: unknown): string | null {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH && current && typeof current === "object"; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return null;
}

/** Serialization failure or deadlock: the whole transaction can be retried. */
export function isRetryableConflict(error: unknown): boolean {
  const code = pgErrorCode(error);
  return code === "40001" || code === "40P01";
}

/** Full jitter: uniform in [0, min(cap, base * 2^(attempt-1))). */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  return Math.floor(random() * Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (attempt - 1)));
}

/** Run `attempt` until it succeeds, retrying conflicts; exhaustion is the refusal `busy`. */
export async function runWithRetry<T>(
  attempt: (attemptNumber: number) => Promise<T>,
  { maxAttempts = MAX_ATTEMPTS, sleep = defaultSleep, random = Math.random, onRetry }: RetryOptions = {},
): Promise<T> {
  let lastConflict: unknown;
  for (let attemptNumber = 1; attemptNumber <= maxAttempts; attemptNumber++) {
    try {
      return await attempt(attemptNumber);
    } catch (error) {
      if (!isRetryableConflict(error)) throw error;
      lastConflict = error;
      if (attemptNumber < maxAttempts) {
        onRetry?.(attemptNumber, error);
        await sleep(backoffDelay(attemptNumber, random));
      }
    }
  }
  throw Object.assign(new OpError("busy"), { cause: lastConflict });
}
