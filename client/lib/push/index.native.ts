/**
 * Push notifications on a phone (`@mrmeg/expo-platform/push`), for the app's
 * kinds in `core/notifications/kinds.ts`.
 *
 * Off without an EAS project id (`EAS_PROJECT_ID`, which `app.config.ts` puts
 * in `extra.eas`): `expo-notifications` is then never loaded and nothing asks.
 * With one, only `requestPushPermission()` shows the system's question, and
 * only the button in Settings calls it. A device that already said yes is
 * registered again each time its person is known, since tokens change.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import { router, type Href } from "expo-router";
import i18next from "i18next";
import { AppState, Platform } from "react-native";

import { createPushClient, type PushClient } from "@mrmeg/expo-platform/push";

import { getAuthToken } from "@/client/lib/api/authToken";
import { tokenSubject } from "@/client/lib/analytics/tokenSubject";
import { logDev } from "@/client/lib/devtools";
import { createAppOpsClient } from "@/client/lib/ops/client";
import { notificationKinds } from "@/core/notifications/kinds";

import type { PushPermission } from "./types";

export type { PushPermission } from "./types";

const DEVICE_ID_KEY = "push.deviceId";
/** Signing out never waits longer than this for the server to forget the device. */
const RELEASE_TIMEOUT_MS = 3_000;

const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;

/** Who is signed in; `undefined` until the session has been read. */
let userId: string | null | undefined;
/** Set once the server has this device as `userId` has it, so it is not told again. */
let synced = false;
/** Between `releasePush()` and the next `setPushUser()`: the person is leaving. */
let leaving = false;
let deviceId: Promise<string> | undefined;
let client: Promise<PushClient> | undefined;

type Notifications = typeof import("expo-notifications");
let notifications: Notifications | undefined;

function loadNotifications(): Notifications {
  if (notifications) return notifications;
  const loaded = require("expo-notifications") as Notifications;
  // One that arrives while the app is open still shows, without a sound.
  loaded.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  return notifications = loaded;
}

/** A random id for this installation; it names the device to the server and nothing else. */
function installationId(): Promise<string> {
  return deviceId ??= (async () => {
    const saved = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (saved) return saved;
    const created = Crypto.randomUUID();
    await AsyncStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  })().catch((error) => {
    deviceId = undefined;
    throw error;
  });
}

/** Calls as one person only: when the session has moved on to someone else, the call is not made. */
function opsForUser(owner: string | null) {
  return createAppOpsClient({
    getToken: owner === null
      ? () => undefined
      : async () => {
        const token = await getAuthToken();
        if (!token || tokenSubject(token) !== owner) throw new Error("The session changed");
        return token;
      },
  });
}

function pushClient(): Promise<PushClient> {
  return client ??= installationId().then((id) =>
    createPushClient({
      platform: Platform.OS === "ios" ? "ios" : "android",
      projectId,
      deviceId: id,
      appVersion: Constants.expoConfig?.version,
      // The language chosen in Settings, which need not be the phone's.
      getLocale: () => i18next.language || Intl.DateTimeFormat().resolvedOptions().locale,
      kinds: notificationKinds,
      storage: AsyncStorage,
      getUserId: () => userId ?? null,
      opsForUser,
      navigate: (path) => router.push(path as Href),
      loadNotifications,
      onError: (step) => logDev(`Push: ${step} failed`),
    }),
  ).catch((error) => {
    client = undefined;
    throw error;
  });
}

/**
 * Tell the server whose device this is, if it has not been told. Signed out,
 * that also retries a release that failed: after an offline sign-out the saved
 * registration is still the last person's, and they would go on being notified.
 */
function syncDevice(): void {
  if (!projectId || userId === undefined || synced || leaving) return;
  const person = userId;
  void pushClient()
    .then(async (push) => {
      const done = person === null ? await push.unregister().then(() => true) : await push.registerForPush();
      if (person === userId && !leaving) synced = done;
    })
    .catch((error) => logDev("Push: could not update this device:", error));
}

/** Who is signed in, once that is known. Registers the device for them if it may already notify. */
export function setPushUser(next: string | null): void {
  leaving = false;
  if (userId !== next) synced = false;
  userId = next;
  syncDevice();
}

/**
 * Follow taps, the one that opened the app included, and keep the device up to
 * date: on return to the app, where the permission or the connection may have
 * changed, and in another language. Call after `setPushUser`, or that first tap
 * has no owner.
 */
export function startPush(): () => void {
  if (!projectId) return () => {};
  let stopped = false;
  let stop: (() => void) | undefined;
  pushClient()
    .then((push) => {
      if (!stopped) stop = push.start();
    })
    .catch((error) => logDev("Push: could not start:", error));
  const appState = AppState.addEventListener("change", (state) => {
    if (state === "active") syncDevice();
  });
  const onLanguage = () => {
    if (!userId) return;
    synced = false;
    syncDevice();
  };
  i18next.on("languageChanged", onLanguage);
  return () => {
    stopped = true;
    stop?.();
    appState.remove();
    i18next.off("languageChanged", onLanguage);
  };
}

export async function pushPermission(): Promise<PushPermission> {
  if (!projectId) return "unavailable";
  const status = await loadNotifications().getPermissionsAsync();
  if (status.granted) return "granted";
  return status.canAskAgain ? "ask" : "blocked";
}

/** The system's question. Call it from a press only. Throws when the device cannot be registered. */
export async function requestPushPermission(): Promise<PushPermission> {
  if (!projectId) return "unavailable";
  synced = await (await pushClient()).requestPermission();
  return pushPermission();
}

/** Before signing out, while the session still works: the next person gets none of this one's. Never throws. */
export async function releasePush(): Promise<void> {
  if (!projectId || !userId) return;
  const person = userId;
  leaving = true;
  synced = false;
  const release = pushClient()
    .then((push) => push.unregister(person))
    .catch((error) => logDev("Push: could not release this device:", error));
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([release, new Promise<void>((resolve) => { timer = setTimeout(resolve, RELEASE_TIMEOUT_MS); })]);
  clearTimeout(timer);
}

/** This installation's id, for a write that notifies the person's other devices. */
export async function pushDeviceId(): Promise<string | undefined> {
  if (!projectId) return undefined;
  return installationId().catch(() => undefined);
}
