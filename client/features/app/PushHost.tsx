import { useEffect, useState } from "react";

import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { setPushUser, startPush } from "@/client/lib/push";

/**
 * Tells push who is signed in, then follows taps on notifications. Draws
 * nothing and does nothing on web. It waits until the session has been read:
 * a tap that opened the app belongs to someone, and is dropped if that is not
 * the person signed in.
 */
export function PushHost() {
  const state = useAuthStore((store) => store.state);
  const userId = useAuthStore((store) => store.user?.userId ?? null);
  const [read, setRead] = useState(state !== "loading");
  if (!read && state !== "loading") setRead(true);

  useEffect(() => {
    if (state !== "loading") setPushUser(userId);
  }, [state, userId]);
  useEffect(() => (read ? startPush() : undefined), [read]);

  return null;
}
