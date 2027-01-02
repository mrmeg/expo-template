import type { User } from "./authStore";

/**
 * Who was last signed in on this device, for a start without signal
 * (`authStore.restoreLastUser`). Native keeps it (`lastUser.native.ts`); a web
 * page cannot open without its server, so here there is nothing to keep.
 */
export async function readLastUser(): Promise<User | null> {
  return null;
}

export function rememberLastUser(_user: User): void {}

export function forgetLastUser(): void {}
