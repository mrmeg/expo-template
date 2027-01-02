/**
 * What both trackers share: where events go, who is asking, and when to stop.
 * The user is never in the payload; the server reads it from the token.
 */
import Constants from "expo-constants";
import type { Transport } from "@mrmeg/expo-analytics";

import { ANALYTICS_NOT_CONFIGURED } from "@/core/analytics/events";
import { resolveApiUrl } from "@/client/lib/api/apiOrigin";
import { getAuthToken } from "@/client/lib/api/authToken";

import type { QueueOwner } from "./queueOwner";

/** @throws {ApiOriginError} on a native release build without `EXPO_PUBLIC_API_URL`. */
export function trackerOptions(turnOff: () => void, owner: Pick<QueueOwner, "authorize">) {
  const transport: Transport = async ({ url, headers, body, keepalive }) => {
    const response = await fetch(url, { method: "POST", headers, body, keepalive });
    // The token was refused: a fresh one may not be. The tracker drops what a 4xx refused, and keeps what a 503 did.
    if (response.status === 401) return { status: 503 };
    if (response.status !== 404) return { status: response.status };
    const answer: unknown = await response.json().catch(() => null);
    if ((answer as { error?: unknown } | null)?.error === ANALYTICS_NOT_CONFIGURED) {
      // This server has no database: nothing sent later would arrive either.
      turnOff();
      return { status: 404 };
    }
    // Someone else's 404: kept too.
    return { status: 503 };
  };
  return {
    endpoint: resolveApiUrl("/api/analytics/e"),
    appVersion: Constants.expoConfig?.version,
    headers: async (): Promise<Record<string, string>> => {
      const token = await getAuthToken();
      await owner.authorize(token);
      return token ? { Authorization: `Bearer ${token}` } : {};
    },
    transport,
    onError: (error: unknown) => {
      if (__DEV__) console.warn("Analytics:", error);
    },
  };
}
