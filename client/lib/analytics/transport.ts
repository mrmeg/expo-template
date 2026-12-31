/**
 * What both trackers share: where events go, who is asking, and when to stop.
 * The user is never in the payload; the server reads it from the token.
 */
import Constants from "expo-constants";
import type { Transport } from "@mrmeg/expo-analytics";

import { resolveApiUrl } from "@/client/lib/api/apiOrigin";
import { getAuthToken } from "@/client/lib/api/authToken";

/** @throws {ApiOriginError} on a native release build without `EXPO_PUBLIC_API_URL`. */
export function trackerOptions(turnOff: () => void) {
  const transport: Transport = async ({ url, headers, body, keepalive }) => {
    const { status } = await fetch(url, { method: "POST", headers, body, keepalive });
    // This server has no analytics (no database): nothing sent later would arrive either.
    if (status === 404) turnOff();
    return { status };
  };
  return {
    endpoint: resolveApiUrl("/api/analytics/e"),
    appVersion: Constants.expoConfig?.version,
    headers: async (): Promise<Record<string, string>> => {
      const token = await getAuthToken();
      return token ? { Authorization: `Bearer ${token}` } : {};
    },
    transport,
    onError: (error: unknown) => {
      if (__DEV__) console.warn("Analytics:", error);
    },
  };
}
