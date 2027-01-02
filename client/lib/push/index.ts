/**
 * Push notifications on web: none. Same exports as `index.native.ts`, and
 * nothing here imports `@mrmeg/expo-platform` or `expo-notifications`, so the
 * web bundle carries neither.
 */
import type { PushPermission } from "./types";

export type { PushPermission } from "./types";

export function preparePush(): void {}

export function setPushUser(_userId: string | null): void {}

export function startPush(): () => void {
  return () => {};
}

export function onPushChange(_listener: () => void): () => void {
  return () => {};
}

export async function pushPermission(): Promise<PushPermission> {
  return "unavailable";
}

export async function requestPushPermission(): Promise<PushPermission> {
  return "unavailable";
}

export async function releasePush(): Promise<void> {}

export async function pushDeviceId(): Promise<string | undefined> {
  return undefined;
}
