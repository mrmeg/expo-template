/**
 * Run a read in-process for a web loader: the same runtime, definition and
 * checks the `/api/ops` route uses, without a request to it. The caller is
 * resolved from the page request the way the route resolves it (the bearer
 * token, `./identity.ts`), so a browser's page request, which carries none, is
 * anonymous and a signed-in read answers `unauthenticated`.
 *
 * The result is plain JSON, for `useLoaderData`, and never throws a refusal:
 * the screen decides what each one shows.
 */
import { isOpError, type AnyOperation, type InputOf, type OutputOf } from "@mrmeg/ops";

import { clientAddressOf } from "@/server/http/clientAddress";

import { resolveIdentity, type RequestLike } from "./identity";
import { getOpsRuntime, type AppRuntime } from "./runtime";

export type LoadedOperation<T> =
  | { readonly status: "ready"; readonly data: T }
  /** No `DATABASE_URL` on this server. */
  | { readonly status: "not_configured" }
  | { readonly status: "refused"; readonly code: string; readonly message: string };

export async function loadOperation<C extends AnyOperation>(
  request: RequestLike | undefined,
  definition: C,
  input: InputOf<C>,
  /** The process's runtime by default; the database suites pass their own. */
  runtime: AppRuntime | null = getOpsRuntime(),
): Promise<LoadedOperation<OutputOf<C>>> {
  if (!runtime) return { status: "not_configured" };
  try {
    const identity = request ? await resolveIdentity(request) : null;
    const outcome = await runtime.call(definition, input, {
      identity,
      caller: { surface: "app" },
      clientIp: request ? clientAddressOf(request) : null,
    });
    if (outcome.status !== "done") {
      return { status: "refused", code: "internal", message: "This read waited for approval, which a read never does." };
    }
    return { status: "ready", data: outcome.data };
  } catch (error) {
    if (isOpError(error)) return { status: "refused", code: error.code, message: error.message };
    throw error;
  }
}
