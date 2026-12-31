/**
 * The app's one operations client: every `/api/ops` call from a screen goes
 * through it (`client.call(definition, input)`, or `opQuery` / `opMutation`
 * from `@mrmeg/ops/react-query`).
 *
 * - Where: each request URL resolves like every other `/api/*` request
 *   (`client/lib/api/apiOrigin.ts`): relative on web and native development,
 *   `EXPO_PUBLIC_API_URL` on a native build, and a native release build
 *   without it fails closed (the client answers `unreachable`).
 * - Who: the bearer token from `client/lib/api/authToken.ts`, which auth
 *   registers at startup; none when auth is off or signed out.
 * - Which app: `X-App-Version` (the app config's version) and
 *   `X-App-Platform`, which drive the server's minimum-version gate. The first
 *   `update_required` refusal sets `./updateRequired.ts`.
 * - In development every answer is parsed through its definition's output.
 *
 * Module scope is fine here, unlike the query client: it holds no response
 * data, only the once-per-process `update_required` notice.
 */
import Constants from "expo-constants";
import { Platform } from "react-native";

import { createOpsClient, type FetchLike, type OpsClient, type OpsClientOptions } from "@mrmeg/ops/client";

import { resolveApiUrl } from "@/client/lib/api/apiOrigin";
import { getAuthToken } from "@/client/lib/api/authToken";

import { notifyUpdateRequired } from "./updateRequired";

/** `fetch` against the API origin; `resolveApiUrl` throws (no request) on a native release build without one. */
export const apiFetch: FetchLike = (url, init) => fetch(resolveApiUrl(url), init);

/** The app's client; tests pass their own `fetch` (and `retries: 0`). */
export function createAppOpsClient(options: Pick<OpsClientOptions, "fetch" | "retries"> = {}): OpsClient {
  return createOpsClient({
    // Paths only: `apiFetch` adds the origin per request, so a test or a
    // config change never leaves a stale origin baked in.
    baseUrl: "",
    fetch: options.fetch ?? apiFetch,
    ...(options.retries === undefined ? {} : { retries: options.retries }),
    getToken: getAuthToken,
    // A weak signal gives no answer rather than an error.
    timeoutMs: 15_000,
    appVersion: Constants.expoConfig?.version,
    platform: Platform.OS,
    validateOutput: __DEV__,
    onUpdateRequired: notifyUpdateRequired,
  });
}

export const opsClient: OpsClient = createAppOpsClient();
