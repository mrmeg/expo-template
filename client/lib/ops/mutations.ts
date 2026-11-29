/**
 * `opMutation` (from `@mrmeg/ops/react-query`) resolves to the output alone.
 * An undoable write's screen also needs the call's journal id, to offer
 * `opsClient.undo(journalId)`: this is the same option object with
 * `{ data, journalId }` as its result. Same key, same `meta.invalidates`, so
 * the query client's `MutationCache` invalidates the reads it makes stale.
 *
 * The client keeps one idempotency key across its own retries of a call;
 * the app's query client does not retry mutations, so each mutate is one call.
 */
import type { AnyOperation, InputOf, OutputOf } from "@mrmeg/ops";
import type { OpsClient } from "@mrmeg/ops/client";
import { invalidationKeys } from "@mrmeg/ops/react-query";

export interface Journaled<C extends AnyOperation> {
  readonly data: OutputOf<C>;
  /** Null for a read; a write's journal row otherwise. */
  readonly journalId: string | null;
}

export function opJournaledMutation<C extends AnyOperation>(client: OpsClient, definition: C) {
  return {
    mutationKey: [definition.name] as const,
    meta: { invalidates: invalidationKeys(definition) },
    mutationFn: async (input: InputOf<C>): Promise<Journaled<C>> => {
      const result = await client.safeCall(definition, input);
      if (result.status === "refused") throw result.error;
      if (result.status === "awaiting_confirmation") {
        // Only a call from outside the app waits; the app's calls run at once.
        throw new Error(`${definition.name} is waiting for approval: ${result.message}`);
      }
      return { data: result.data, journalId: result.journalId };
    },
  };
}
