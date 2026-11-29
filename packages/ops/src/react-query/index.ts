/**
 * `@mrmeg/ops/react-query`: plain option objects for TanStack Query. Imports
 * nothing from React or TanStack; spread them into `useQuery`/`useMutation`.
 */
import type { AnyOperation, InputOf } from "../operation";
import { newIdempotencyKey, type CallResult, type OpsClient } from "../client/index";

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
