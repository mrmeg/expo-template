/**
 * `@mrmeg/ops/react-query`: plain option objects for TanStack Query. Imports
 * nothing from React or TanStack; spread them into `useQuery`/`useMutation`.
 */
import type { AnyContract, InputOf } from "../contract.ts";
import { newIdempotencyKey, type CallResult, type OpsClient } from "../client/index.ts";

export function opQuery<C extends AnyContract>(client: OpsClient, contract: C, input: InputOf<C>) {
  return {
    queryKey: [contract.name, input] as const,
    queryFn: ({ signal }: { signal?: AbortSignal }): Promise<CallResult<C>> => client.call(contract, input, { signal }),
  };
}

/**
 * TanStack Query retries a mutation by calling `mutationFn` again with the
 * same variables object, so the key is remembered per variables object: a
 * retry reuses it and a committed write replays instead of running twice.
 * (A primitive input cannot be remembered and gets a key per attempt.)
 */
export function opMutation<C extends AnyContract>(client: OpsClient, contract: C) {
  const keys = new WeakMap<object, string>();
  return {
    mutationKey: [contract.name] as const,
    mutationFn: (input: InputOf<C>): Promise<CallResult<C>> => {
      let idempotencyKey: string | undefined;
      if (typeof input === "object" && input !== null) {
        idempotencyKey = keys.get(input) ?? newIdempotencyKey();
        keys.set(input, idempotencyKey);
      }
      return client.call(contract, input, { idempotencyKey });
    },
  };
}
