/** The app binds its transaction and identity types to the package once. */
import { opsFor } from "@mrmeg/ops/server";

import type { Tx } from "./db/adapter.ts";

export interface AppIdentity {
  subject: string;
}

export const { implement, createRuntime } = opsFor<Tx, AppIdentity>();
