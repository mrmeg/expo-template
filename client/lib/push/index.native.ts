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

import { createPushClient, isNotificationFor, type PushClient } from "@mrmeg/expo-platform/push";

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
/** After a failure: 5 seconds, then twice as long each time, up to 5 minutes. */
const RETRY_MS = 5_000;
const MAX_RETRY_MS = 300_000;
/** Expo drops a notification its handler has not answered for in 3 seconds. */
const IDENTIFY_MS = 2_000;

const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;

/** Who is signed in; `undefined` until the session has been read. */
let userId: string | null | undefined;
/** Set once the server has this device as `userId` has it, so it is not told again. */
let synced = false;
/** The newest try to tell the server. An older one that answers later decides nothing. */
let attempt = 0;
/** Someone else's notification arrived, so the server has this phone wrong whatever is saved here. */
let stray = false;
/** Between `releasePush()` and the next `setPushUser()`: the person is leaving. */
let leaving = false;
/** The last try to tell the server failed; another is on its way. */
let failed = false;
let failures = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
let deviceId: Promise<string> | undefined;
let client: Promise<PushClient> | undefined;
let identify!: () => void;
/** Settles with the first `setPushUser`. */
const identified = new Promise<void>((resolve) => { identify = resolve; });

/** When `work` is done, or after `ms` without it. */
async function settled(work: Promise<void>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([work, new Promise<void>((resolve) => { timer = setTimeout(resolve, ms); })]);
  clearTimeout(timer);
}

type Notifications = typeof import("expo-notifications");
let notifications: Notifications | undefined;

function loadNotifications(): Notifications {
  if (notifications) return notifications;
  const loaded = require("expo-notifications") as Notifications;
  // One that arrives while the app is open still shows, without a sound.
  loaded.setNotificationHandler({
    handleNotification: async ({ request }) => {
      // At launch the session may still be on its way: whose it is can wait a moment.
      if (userId === undefined && !isNotificationFor(userId, request.content.data)) await settled(identified, IDENTIFY_MS);
      const mine = isNotificationFor(userId, request.content.data);
      // The server still has this phone as someone else's: tell it again.
      if (!mine && userId !== undefined) {
        synced = false;
        stray = true;
        syncDevice();
      }
      return { shouldShowBanner: mine, shouldShowList: mine, shouldPlaySound: false, shouldSetBadge: false };
    },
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

function setFailed(next: boolean): void {
  if (!next) failures = 0;
  if (failed === next) return;
  failed = next;
  for (const listener of listeners) listener();
}

function tryLater(): void {
  synced = false;
  setFailed(true);
  clearTimeout(retry);
  retry = setTimeout(syncDevice, Math.min(RETRY_MS * 2 ** failures++, MAX_RETRY_MS));
}

/**
 * Tell the server whose device this is, if it has not been told. Signed out,
 * that also finishes a release that failed: after an offline sign-out the saved
 * registration is still the last person's, and they would go on being
 * notified. A failure is tried again while the app is open, without waiting
 * for the person to leave it and come back.
 *
 * Tries can overlap (a return to the app, another language), and only the
 * newest one's answer counts: the older success says nothing about what the
 * newer one failed to tell.
 */
function syncDevice(): void {
  clearTimeout(retry);
  if (!projectId || userId === undefined || synced || leaving) return;
  const person = userId;
  const mine = ++attempt;
  const wrong = stray;
  void pushClient()
    .then(async (push) => {
      // Signed out, `unregister` stops at a phone that is saved as nobody's.
      // When the server shows otherwise, registering it for nobody corrects that.
      const done = person === null && !wrong ? await push.unregister().then(() => true) : await push.registerForPush();
      if (mine !== attempt || person !== userId || leaving) return;
      synced = done;
      if (done) stray = false;
      setFailed(false);
    })
    .catch((error) => {
      logDev("Push: could not update this device:", error);
      if (mine !== attempt || person !== userId || leaving) return;
      tryLater();
    });
}

/** Someone else's notifications do not stay on this phone's lock screen. */
function dismissForeign(): void {
  if (!projectId || userId === undefined) return;
  void pushClient()
    .then((push) => push.dismissForeign())
    .catch((error) => logDev("Push: could not clear old notifications:", error));
}

/** From the start of the app: without a handler, one that arrives while it is open is not shown to anyone. */
export function preparePush(): void {
  if (projectId) loadNotifications();
}

/** Who is signed in, once that is known. Registers the device for them if it may already notify. */
export function setPushUser(next: string | null): void {
  leaving = false;
  if (userId !== next) {
    synced = false;
    setFailed(false);
  }
  userId = next;
  identify();
  syncDevice();
  dismissForeign();
}

/** Calls back when `pushPermission()` may answer differently. */
export function onPushChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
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
    if (state !== "active") return;
    syncDevice();
    dismissForeign();
  });
  const onLanguage = () => {
    if (!userId) return;
    synced = false;
    syncDevice();
  };
  i18next.on("languageChanged", onLanguage);
  return () => {
    stopped = true;
    clearTimeout(retry);
    stop?.();
    appState.remove();
    i18next.off("languageChanged", onLanguage);
  };
}

export async function pushPermission(): Promise<PushPermission> {
  if (!projectId) return "unavailable";
  const status = await loadNotifications().getPermissionsAsync();
  if (status.granted) return failed ? "unregistered" : "granted";
  return status.canAskAgain ? "ask" : "blocked";
}

/** The system's question. Call it from a press only. Throws when the device cannot be registered. */
export async function requestPushPermission(): Promise<PushPermission> {
  if (!projectId) return "unavailable";
  const mine = ++attempt;
  try {
    const done = await (await pushClient()).requestPermission();
    if (mine === attempt) {
      synced = done;
      setFailed(false);
    }
  } catch (error) {
    if (mine === attempt) tryLater();
    throw error;
  }
  return pushPermission();
}

/** Before signing out, while the session still works: the next person gets none of this one's. Never throws. */
export async function releasePush(): Promise<void> {
  if (!projectId || !userId) return;
  const person = userId;
  leaving = true;
  attempt++;
  synced = false;
  clearTimeout(retry);
  const release = pushClient()
    .then((push) => push.unregister(person))
    .catch((error) => logDev("Push: could not release this device:", error));
  await settled(release, RELEASE_TIMEOUT_MS);
}

/** This installation's id, for a write that notifies the person's other devices. */
export async function pushDeviceId(): Promise<string | undefined> {
  if (!projectId) return undefined;
  return installationId().catch(() => undefined);
}
