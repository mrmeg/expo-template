import { useEffect, useState } from "react";

import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { preparePush, setPushUser, startPush } from "@/client/lib/push";

/**
 * Tells push who is signed in, then follows taps on notifications. Draws
 * nothing and does nothing on web. It waits until the session has been read:
 * a tap that opened the app belongs to someone, and is dropped if that is not
 * the person signed in.
 */
export function PushHost() {
  // A sign-out that failed keeps the user in the store; they are signed out all the same.
  const userId = useAuthStore((store) => (store.state === "authenticated" ? store.user?.userId ?? null : null));
  // Opened offline, the session can't be read, and that signs nobody out.
  const known = useAuthStore((store) => store.state !== "loading" && !(store.sessionUnread && store.state === "unauthenticated"));
  const [read, setRead] = useState(known);
  if (!read && known) setRead(true);

  // At once: a notification can arrive while the session is being read.
  useEffect(preparePush, []);
  useEffect(() => {
    if (known) setPushUser(userId);
  }, [known, userId]);
  useEffect(() => (read ? startPush() : undefined), [read]);

  return null;
}
