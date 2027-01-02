import AsyncStorage from "@react-native-async-storage/async-storage";
import type { User } from "./authStore";

const KEY = "auth.last-user.v1";

/** What storage holds, as far as this process knows, so an unchanged user is not written again. */
let kept: string | null | undefined;
let writes: Promise<unknown> = Promise.resolve();

function keep(value: string | null): void {
  if (kept === value) return;
  kept = value;
  writes = writes.then(() => (value === null ? AsyncStorage.removeItem(KEY) : AsyncStorage.setItem(KEY, value))).catch(() => {
    kept = undefined;
  });
}

export async function readLastUser(): Promise<User | null> {
  await writes;
  try {
    const user = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null") as Partial<User> | null;
    if (typeof user?.userId !== "string" || typeof user.username !== "string") return null;
    return { userId: user.userId, username: user.username, email: user.email };
  } catch {
    return null;
  }
}

export function rememberLastUser({ userId, username, email }: User): void {
  keep(JSON.stringify({ userId, username, email }));
}

export function forgetLastUser(): void {
  keep(null);
}
