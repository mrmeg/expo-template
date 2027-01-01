import type { OpsClient } from "@mrmeg/ops/client";
import { categoryIdFor, DEFAULT_ANDROID_CHANNEL, PASSIVE_ANDROID_CHANNEL } from "./channels";
import { isInAppPath, notificationKinds, type AnyNotification, type NotificationData } from "./kinds";
import { registerToken, unregisterToken, type PushPlatform } from "./operations";

export interface PushStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface NotificationResponse {
  actionIdentifier: string;
  notification: { request: { identifier: string; content: { data?: unknown } } };
}

export interface NotificationsModule {
  DEFAULT_ACTION_IDENTIFIER: string;
  AndroidImportance: { LOW: number; DEFAULT: number };
  getPermissionsAsync(): Promise<{ granted: boolean }>;
  requestPermissionsAsync(): Promise<{ granted: boolean }>;
  getExpoPushTokenAsync(options: { projectId: string }): Promise<{ data: string }>;
  setNotificationCategoryAsync(id: string, actions: {
    identifier: string;
    buttonTitle: string;
    options: { opensAppToForeground: boolean };
  }[]): Promise<unknown>;
  setNotificationChannelAsync(id: string, channel: { name: string; importance: number; sound?: null }): Promise<unknown>;
  addNotificationResponseReceivedListener(listener: (response: NotificationResponse) => void): { remove(): void };
  getLastNotificationResponse?: () => NotificationResponse | null;
  getLastNotificationResponseAsync?: () => Promise<NotificationResponse | null>;
}

export interface PushClientOptions {
  platform: PushPlatform | "web";
  projectId?: string;
  deviceId: string;
  getLocale?: () => string | undefined;
  appVersion?: string;
  kinds: readonly AnyNotification[];
  storage: PushStorage;
  /** Current, fully resolved identity. */
  getUserId: () => string | null;
  /** Return an ops client whose credential is bound to the supplied identity. */
  opsForUser: (userId: string | null) => Pick<OpsClient, "call">;
  navigate: (path: string) => void;
  loadNotifications?: () => NotificationsModule | null | Promise<NotificationsModule | null>;
  /** Background listener errors expose the step only. */
  onError?: (step: "listen" | "response") => void;
}

export interface PushClient {
  syncCategories(): Promise<void>;
  registerForPush(): Promise<boolean>;
  requestPermission(): Promise<boolean>;
  /**
   * Take the device from `leavingUserId`. Without an argument, while signed
   * out: from whoever was registered last, for a sign-out that did not reach
   * the server. The registration stays saved until the server has answered.
   */
  unregister(leavingUserId?: string | null): Promise<void>;
  handleResponse(response: NotificationResponse): Promise<void>;
  start(): () => void;
}

interface Registration {
  userId: string | null;
  token: string;
}

function record(value: unknown): value is NotificationData {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

/** Runs one piece of work at a time, in order; a failure does not stop the next. */
function queue() {
  let pending = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const result = pending.then(work);
    pending = result.then(() => {}, () => {});
    return result;
  };
}

export function createPushClient(options: PushClientOptions): PushClient {
  const { storage, getUserId, opsForUser, platform, projectId } = options;
  const kinds = notificationKinds(options.kinds);
  const registrationKey = `expo-platform:${projectId ?? ""}:registration`;
  const responsesKey = `expo-platform:${projectId ?? ""}:responses`;
  let module: Promise<NotificationsModule | null> | undefined;
  let categories: Promise<void> | undefined;
  const notifications = () => {
    if (platform === "web" || !projectId) return Promise.resolve(null);
    return module ??= Promise.resolve().then(() => options.loadNotifications?.() ?? null);
  };
  const serialize = queue();
  // Its own queue: a tap does not wait for a registration on a slow connection.
  const inResponseOrder = queue();
  async function registration(): Promise<Registration | null> {
    const value = JSON.parse(await storage.getItem(registrationKey) ?? "null") as unknown;
    if (!record(value) || !(value.userId === null || typeof value.userId === "string") || typeof value.token !== "string") return null;
    return { userId: value.userId, token: value.token };
  }
  async function sync(n: NotificationsModule) {
    if (platform === "android") {
      const channels = new Map([[DEFAULT_ANDROID_CHANNEL, "Notifications"]]);
      for (const kind of kinds.values()) {
        if (kind.androidChannel) channels.set(kind.androidChannel.id, kind.androidChannel.name);
      }
      for (const [id, name] of channels) {
        await n.setNotificationChannelAsync(id, { name, importance: n.AndroidImportance.DEFAULT });
      }
      await n.setNotificationChannelAsync(PASSIVE_ANDROID_CHANNEL, {
        name: "Quiet notifications", importance: n.AndroidImportance.LOW, sound: null,
      });
    }
    for (const kind of kinds.values()) {
      if (!kind.actions?.length) continue;
      await n.setNotificationCategoryAsync(categoryIdFor(kind.kind), kind.actions.map((action) => ({
        identifier: action.id,
        buttonTitle: action.title,
        options: { opensAppToForeground: action.foreground ?? true },
      })));
    }
  }

  async function syncCategories() {
    const n = await notifications();
    if (!n) return;
    await (categories ??= sync(n).catch((error) => {
      categories = undefined;
      throw error;
    }));
  }

  const register = (prompt: boolean, userId: string | null) => serialize(async () => {
    const n = await notifications();
    if (!n || !projectId || platform === "web" || userId !== getUserId()) return false;
    await syncCategories();
    const settings = await n.getPermissionsAsync();
    if (!settings.granted && (!prompt || !(await n.requestPermissionsAsync()).granted)) return false;
    const { data: token } = await n.getExpoPushTokenAsync({ projectId });
    if (userId !== getUserId()) return false;
    const old = await registration();
    if (userId !== getUserId()) return false;
    if (old && old.token !== token) {
      // The credential of someone who left is gone, so their token is detached
      // signed out. The OS retired it either way: failing here blocks nobody.
      await (async () => opsForUser(old.userId === userId ? userId : null).call(unregisterToken, { provider: "expo", token: old.token }))().catch(() => {});
    }
    if (userId !== getUserId()) return false;
    await opsForUser(userId).call(registerToken, {
      provider: "expo",
      token,
      deviceId: options.deviceId,
      platform,
      locale: options.getLocale?.(),
      appVersion: options.appVersion,
    });
    await storage.setItem(registrationKey, JSON.stringify({ userId, token }));
    return true;
  });

  const handleResponse = (response: NotificationResponse) => inResponseOrder(async () => {
    const n = await notifications();
    if (!n) return;
    const request = response.notification.request;
    const payload = request.content.data;
    const push = record(payload) ? payload.platformPush : null;
    if (!record(push) || typeof push.kind !== "string" || !record(push.data) || typeof push.recipientId !== "string") return;
    const kind = kinds.get(push.kind);
    if (!kind) return;
    const id = typeof push.deliveryId === "string" ? push.deliveryId : request.identifier;
    const responseId = JSON.stringify([id, response.actionIdentifier]);
    const raw = JSON.parse(await storage.getItem(responsesKey) ?? "[]") as unknown;
    const seen: string[] = Array.isArray(raw) ? raw.filter((value): value is string => typeof value === "string") : [];
    if (seen.includes(responseId)) return;
    await storage.setItem(responsesKey, JSON.stringify([...seen.slice(-63), responseId]));
    if (getUserId() !== push.recipientId) return;
    if (response.actionIdentifier === n.DEFAULT_ACTION_IDENTIFIER) {
      const path = kind.route?.(push.data);
      if (isInAppPath(path)) options.navigate(path);
      return;
    }
    const action = kind.actions?.find(({ id }) => id === response.actionIdentifier);
    if (action) await opsForUser(push.recipientId).call(action.operation, action.input(push.data));
  });

  return {
    syncCategories,
    registerForPush: () => register(false, getUserId()),
    requestPermission: () => register(true, getUserId()),
    unregister: (leavingUserId) => serialize(async () => {
      if (platform === "web" || !projectId) return;
      const saved = await registration();
      if (!saved || (leavingUserId !== undefined && saved.userId !== leavingUserId)) return;
      const identity = getUserId();
      if (identity !== null && identity !== leavingUserId) return;
      await opsForUser(identity).call(unregisterToken, { provider: "expo", token: saved.token });
      await storage.removeItem(registrationKey);
    }),
    handleResponse,
    start: () => {
      let stopped = false;
      let listener: { remove(): void } | undefined;
      const receive = (response: NotificationResponse) => {
        if (!stopped) void handleResponse(response).catch(() => options.onError?.("response"));
      };
      void notifications().then(async (n) => {
        if (!n || stopped) return;
        listener = n.addNotificationResponseReceivedListener(receive);
        const last = n.getLastNotificationResponse
          ? n.getLastNotificationResponse()
          : await n.getLastNotificationResponseAsync?.();
        if (last) receive(last);
      }).catch(() => options.onError?.("listen"));
      return () => { stopped = true; listener?.remove(); };
    },
  };
}
