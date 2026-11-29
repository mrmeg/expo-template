/**
 * `@mrmeg/ops/testing`: run operations directly, as a given identity and
 * caller, against the runtime's adapter (a real database), and read the
 * package's own rows.
 */
import type { AnyOperation, InputOf, OutputOf } from "../operation";
import { OpError, isOpError } from "../errors";
import type { CallOptions, Caller, OpsIdentity, Outcome, Runtime } from "../server/runtime";
import * as store from "../server/store";

export function asCaller<Db, Id extends OpsIdentity>(runtime: Runtime<Db, Id>, identity: Id | null, caller: Caller = { surface: "app" }) {
  const options = (key?: string | null): CallOptions<Id> => ({ identity, caller, idempotencyKey: key ?? null });
  return {
    identity,
    caller,
    /** The full outcome (done or awaiting confirmation). */
    call<C extends AnyOperation>(definition: C, input: InputOf<C>, key?: string | null): Promise<Outcome<OutputOf<C>>> {
      return runtime.call(definition, input, options(key));
    },
    /** The output; fails if the call is awaiting confirmation. */
    async data<C extends AnyOperation>(definition: C, input: InputOf<C>, key?: string | null): Promise<OutputOf<C>> {
      const outcome = await runtime.call(definition, input, options(key));
      if (outcome.status !== "done") throw new Error(`${definition.name} is awaiting confirmation (${outcome.journalId})`);
      return outcome.data;
    },
    undo: (journalId: string) => runtime.undo(journalId, options()),
    approve: (journalId: string) => runtime.approve(journalId, options()),
    decline: (journalId: string) => runtime.decline(journalId, options()),
    pending: () => runtime.pending(options()),
  };
}

/** Await a call that must refuse; resolves with the refusal. */
export async function refusalOf(promise: Promise<unknown>): Promise<OpError> {
  try {
    await promise;
  } catch (error) {
    if (isOpError(error)) return error;
    throw error;
  }
  throw new Error("expected a refusal, but the call succeeded");
}

export async function readJournal<Db>(runtime: Runtime<Db, any>, journalId: string): Promise<store.JournalRow | null> {
  const { adapter, names } = runtime["~internals"];
  return adapter.transaction("plain", (tx) => store.findById(tx, names, journalId));
}

export async function readOutbox<Db>(runtime: Runtime<Db, any>): Promise<store.OutboxRow[]> {
  const { adapter, names } = runtime["~internals"];
  return adapter.transaction("plain", (tx) => store.listOutbox(tx, names));
}

/** A logger that keeps every entry, for asserting what went to the log. */
export function memoryLogger() {
  const entries: { level: "info" | "warn" | "error"; message: string; fields: Record<string, unknown> }[] = [];
  const push = (level: "info" | "warn" | "error") => (message: string, fields: Record<string, unknown> = {}) => {
    entries.push({ level, message, fields });
  };
  return { entries, info: push("info"), warn: push("warn"), error: push("error") };
}

export { OpError };
