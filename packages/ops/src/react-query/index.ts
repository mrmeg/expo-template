/**
 * `@mrmeg/ops/react-query`: plain option objects for TanStack Query. Imports
 * nothing from React or TanStack; spread them into `useQuery`/`useMutation`.
 */
import type { AnyOperation, InputOf } from "../operation";
import { newIdempotencyKey, type CallResult, type OfflineQueue, type OpsClient, type SubmitResult } from "../client/index";

/** A query key that matches every cached call of one read: `[name]`. */
export type InvalidationKey = readonly [string];

export function opQuery<C extends AnyOperation>(client: OpsClient, definition: C, input: InputOf<C>) {
  return {
    queryKey: [definition.name, input] as const,
    queryFn: ({ signal }: { signal?: AbortSignal }): Promise<CallResult<C>> => client.call(definition, input, { signal }),
  };
}

/**
 * The query keys a write makes stale: one `[name]` per read its definition
 * lists in `invalidates`. `opQuery` keys start with the name, so each one
 * matches every input of that read.
 */
export function invalidationKeys(definition: AnyOperation): InvalidationKey[] {
  return (definition.invalidates ?? []).map((read) => [read.name] as const);
}

/**
 * TanStack Query retries a mutation by calling `mutationFn` again with the
 * same variables object, so the key is remembered per variables object: a
 * retry reuses it and a committed write replays instead of running twice.
 * (A primitive input cannot be remembered and gets a key per attempt.)
 *
 * `meta.invalidates` carries `invalidationKeys(definition)` for a
 * `MutationCache` `onSuccess` to invalidate (see the README).
 */
export function opMutation<C extends AnyOperation>(client: OpsClient, definition: C) {
  const keys = new WeakMap<object, string>();
  return {
    mutationKey: [definition.name] as const,
    meta: { invalidates: invalidationKeys(definition) },
    mutationFn: (input: InputOf<C>): Promise<CallResult<C>> => {
      let idempotencyKey: string | undefined;
      if (typeof input === "object" && input !== null) {
        idempotencyKey = keys.get(input) ?? newIdempotencyKey();
        keys.set(input, idempotencyKey);
      }
      return client.call(definition, input, { idempotencyKey });
    },
  };
}

/**
 * `opMutation` through the offline queue: resolves to `{ queued: false, data,
 * journalId }`, or to `{ queued: true, id }` when the write waits on the device.
 *
 * `networkMode: "always"` because TanStack Query would otherwise pause the
 * mutation while offline, and the queue would never see it. A queued write has
 * changed nothing on the server yet, so a `MutationCache` that invalidates
 * should skip a result whose `queued` is true.
 */
export function opQueuedMutation<C extends AnyOperation>(
  queue: OfflineQueue,
  definition: C,
  options: { lane?: (input: InputOf<C>) => string } = {},
) {
  const keys = new WeakMap<object, string>();
  return {
    mutationKey: [definition.name] as const,
    meta: { invalidates: invalidationKeys(definition) },
    networkMode: "always" as const,
    mutationFn: (input: InputOf<C>): Promise<SubmitResult<C>> => {
      let idempotencyKey: string | undefined;
      if (typeof input === "object" && input !== null) {
        idempotencyKey = keys.get(input) ?? newIdempotencyKey();
        keys.set(input, idempotencyKey);
      }
      return queue.submit(definition, input, { idempotencyKey, lane: options.lane?.(input) });
    },
  };
}
