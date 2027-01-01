import type { OpsAdapter, OpsTx } from "@mrmeg/ops/server";

export type Query = OpsTx<unknown>["query"];

function sqlState(error: unknown): string | undefined {
  for (let at = error, depth = 0; at instanceof Error && depth < 5; at = at.cause, depth += 1) {
    const code = (at as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
  }
}

/**
 * A short transaction for an effect. Its failures name the SQLSTATE only: the
 * outbox stores and logs an effect's error message, and some drivers put the
 * query's parameters (push tokens, notification text) in theirs.
 *
 * Never wait on a provider inside it, or a slow one holds the app's connections.
 */
export function effectQueries<Db>(adapter: OpsAdapter<Db>) {
  return async <T>(work: (query: Query) => Promise<T>): Promise<T> => {
    try {
      return await adapter.transaction("plain", (tx) => work((sql, params) => tx.query(sql, params)));
    } catch (error) {
      const state = sqlState(error);
      throw new Error(`Platform database query failed${state ? ` (SQLSTATE ${state})` : ""}`);
    }
  };
}
