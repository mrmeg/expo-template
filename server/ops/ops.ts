/**
 * The app's binding to `@mrmeg/ops`, made once: the transaction handlers get
 * as `ctx.db` (Drizzle's), and the caller as `ctx.identity`.
 */
import { opsFor, type DrizzleTx } from "@mrmeg/ops/server";

import type { Database } from "@/server/db/client";

/** What handlers get as `ctx.db`: the call's own Drizzle transaction. */
export type Tx = DrizzleTx<Database>;

/** The signed-in caller, from the verified token (`server/ops/identity.ts`). */
export interface AppIdentity {
  /** The verified user id; the only field `@mrmeg/ops` reads. */
  readonly subject: string;
  readonly email: string | null;
  /** From the token's groups (`cognito:groups`) or a `roles` claim; checked by `authorize`. */
  readonly roles: readonly string[];
}

export const { implement, createRuntime } = opsFor<Tx, AppIdentity>();
