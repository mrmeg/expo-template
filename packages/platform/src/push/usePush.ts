import type { useEffect as ReactEffect } from "react";
import type { PushClient } from "./client";

export function usePush(client: PushClient | null): void {
  // Reading notification definitions does not require React to be installed.
  const { useEffect } = require("react") as { useEffect: typeof ReactEffect };
  useEffect(() => client?.start(), [client]);
}
