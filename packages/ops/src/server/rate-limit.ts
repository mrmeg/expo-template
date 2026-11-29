/**
 * Rate limiting for definitions that declare `rateLimit`. The runtime asks a
 * `RateLimiter` once per call, before the transaction opens. The default
 * counts in this process's memory; a shared limiter (Postgres, Redis) only
 * has to implement `hit`.
 */

export interface RateLimitVerdict {
  readonly allowed: boolean;
  /** When refused: seconds until the caller may try again (sent as `Retry-After`). */
  readonly retryAfterSeconds: number;
}

export interface RateLimiter {
  /** Count one call for `key` and say whether it is within `limit` calls per `windowSeconds`. */
  hit(key: string, limit: number, windowSeconds: number): Promise<RateLimitVerdict>;
}

export interface MemoryRateLimiterOptions {
  /** The clock, in epoch milliseconds. Default `Date.now`. */
  now?: () => number;
  /** Most keys held per window length; past it the oldest key's count restarts. Default 10,000. */
  maxKeys?: number;
}

/** The default `maxKeys`: the most keys a limiter (or the runtime's memory of counted retries) holds per window length. */
export const DEFAULT_MAX_KEYS = 10_000;

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Fixed windows in memory: a key's window starts at its first call and lasts
 * `windowSeconds`. Keys are grouped by window length, so within a group
 * insertion order is expiry order: expired keys are swept from the front when
 * a new window starts, and at `maxKeys` the oldest is evicted.
 *
 * Counts live in one process. Several server processes each count on their
 * own (an Expo Router API route bundle is its own process state too).
 */
export function memoryRateLimiter(options: MemoryRateLimiterOptions = {}): RateLimiter {
  const now = options.now ?? Date.now;
  const maxKeys = Math.max(1, Math.floor(options.maxKeys ?? DEFAULT_MAX_KEYS));
  const groups = new Map<number, Map<string, Bucket>>();

  function sweep(buckets: Map<string, Bucket>, at: number): void {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt > at) return;
      buckets.delete(key);
    }
  }

  return {
    async hit(key, limit, windowSeconds) {
      const at = now();
      const windowMs = windowSeconds * 1000;
      let buckets = groups.get(windowMs);
      if (!buckets) {
        buckets = new Map();
        groups.set(windowMs, buckets);
      }
      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= at) {
        // Re-insert, so the new window moves to the back of the expiry order.
        buckets.delete(key);
        sweep(buckets, at);
        while (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value as string);
        bucket = { count: 0, resetAt: at + windowMs };
        buckets.set(key, bucket);
      }
      bucket.count += 1;
      if (bucket.count <= limit) return { allowed: true, retryAfterSeconds: 0 };
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - at) / 1000)) };
    },
  };
}
