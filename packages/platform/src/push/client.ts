import type { OpsClient } from "@mrmeg/ops/client";
import { categoryIdFor, DEFAULT_ANDROID_CHANNEL, PASSIVE_ANDROID_CHANNEL, taggedRecipient } from "./channels";
import { isInAppPath, isNotificationFor, notificationKinds, type AnyNotification, type NotificationData } from "./kinds";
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
  AndroidImportance: { LOW: number; DEFAULT: number; HIGH: number };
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
  getPresentedNotificationsAsync?: () => Promise<NotificationResponse["notification"][]>;
  dismissNotificationAsync?: (identifier: string) => Promise<void>;
  getLastNotificationResponse?: () => NotificationResponse | null;
  getLastNotificationResponseAsync?: () => Promise<NotificationResponse | null>;
}

export interface PushClientOptions {
  platform: PushPlatform | "web";
  projectId?: string;
  /** This installation's id. Keep it in `storage`, so that losing one loses both. */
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
   * the server; when nothing is saved to say who (the app's storage was
   * cleared), from anyone. The registration stays saved until the server has
   * answered, so call it again after a failure.
   */
  unregister(leavingUserId?: string | null): Promise<void>;
  /** Take notifications for anyone but the current person off the lock screen and the notification list. */
  dismissForeign(): Promise<void>;
  /**
   * The `revision` for a Live Activity or widget token the app registers or
   * releases itself. They share the phone's one count with its Expo token,
   * because releasing that one releases them: numbered apart, the server could
   * take a new registration for one that came late.
   */
  nextRevision(): Promise<number>;
  handleResponse(response: NotificationResponse): Promise<void>;
  start(): () => void;
}

/** What the server was last told, or was being told when the app stopped. `userId: null` is nobody's. */
interface Registration {
  userId: string | null;
  token: string;
  revision: number;
}

/** No step of a registration or release may hold up the ones behind it for longer. */
const STEP_TIMEOUT_MS = 10_000;

async function timed<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error("Push registration timed out"));
      controller.abort();
    }, STEP_TIMEOUT_MS);
  });
  try {
    return await Promise.race([work(controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
  }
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
  const revisionKey = `expo-platform:${projectId ?? ""}:revision`;
  let module: Promise<NotificationsModule | null> | undefined;
  let categories: Promise<void> | undefined;
  const notifications = () => {
    if (platform === "web" || !projectId) return Promise.resolve(null);
    return module ??= Promise.resolve().then(() => options.loadNotifications?.() ?? null);
  };
  const serialize = queue();
  // Its own queue: a tap does not wait for a registration on a slow connection.
  const inResponseOrder = queue();
  const counted = queue();
  /** A clock reading, raised above the last one used, which a clock set back would otherwise repeat. */
  const nextRevision = () => counted(async () => {
    const last = Math.max(Number(await storage.getItem(revisionKey) ?? 0) || 0, (await registration())?.revision ?? 0);
    const next = Math.max(Date.now(), last + 1);
    await storage.setItem(revisionKey, String(next));
    return next;
  });
  async function registration(): Promise<Registration | null> {
    const value = JSON.parse(await storage.getItem(registrationKey) ?? "null") as unknown;
    if (!record(value) || !(value.userId === null || typeof value.userId === "string") || typeof value.token !== "string") return null;
    return { userId: value.userId, token: value.token, revision: typeof value.revision === "number" ? value.revision : 0 };
  }
  /**
   * Save first, then tell the server. An answer that never came still leaves
   * the owner here to release, and the next call, from this launch or another,
   * takes a later revision, so the server can refuse whichever arrives late.
   */
  async function claim(userId: string | null, token: string): Promise<Registration> {
    const next = { userId, token, revision: await nextRevision() };
    await storage.setItem(registrationKey, JSON.stringify(next));
    return next;
  }
  /** `as` is who asks: the person leaving, or null once their session is gone. */
  async function release(saved: Registration, as: string | null) {
    if (platform === "web") return;
    const { revision, token } = await claim(saved.userId, saved.token);
    await timed((signal) => opsForUser(as).call(
      unregisterToken, { provider: "expo", token, deviceId: options.deviceId, platform, revision }, { signal },
    ));
    // Unless someone else has registered since.
    if ((await registration())?.revision === revision) {
      await storage.setItem(registrationKey, JSON.stringify({ userId: null, token, revision }));
    }
  }
  async function sync(n: NotificationsModule) {
    if (platform === "android") {
      const channels = new Map([[DEFAULT_ANDROID_CHANNEL, "Notifications"]]);
      for (const kind of kinds.values()) {
        if (kind.androidChannel) channels.set(kind.androidChannel.id, kind.androidChannel.name);
      }
      // Only a HIGH channel shows a banner over other apps, and once a channel
      // exists the app cannot raise it.
      const urgent = new Set([...kinds.values()]
        .filter(({ urgency }) => urgency === "time-sensitive")
        .map(({ androidChannel }) => androidChannel?.id ?? DEFAULT_ANDROID_CHANNEL));
      for (const [id, name] of channels) {
        await n.setNotificationChannelAsync(id, {
          name, importance: urgent.has(id) ? n.AndroidImportance.HIGH : n.AndroidImportance.DEFAULT,
        });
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

  async function register(prompt: boolean, userId: string | null): Promise<boolean> {
    const n = await notifications();
    if (!n || !projectId || platform === "web" || userId !== getUserId()) return false;
    await syncCategories();
    // First of all the last person's: the steps below can fail or be refused.
    // Their credential is gone, so this is signed out. The registration itself
    // takes the phone from them too, so a failure here stops nothing.
    const last = await registration();
    if (last && last.userId !== null && last.userId !== userId) await release(last, null).catch(() => {});
    const settings = await n.getPermissionsAsync();
    if (!settings.granted && (!prompt || !(await n.requestPermissionsAsync()).granted)) return false;
    const { data: token } = await timed(() => n.getExpoPushTokenAsync({ projectId }));
    if (userId !== getUserId()) return false;
    const old = await registration();
    if (old && old.userId !== null && old.token !== token) {
      // The OS retired the old token: failing to say so blocks nobody.
      await release(old, old.userId === userId ? userId : null).catch(() => {});
    }
    if (userId !== getUserId()) return false;
    const { revision } = await claim(userId, token);
    await timed((signal) => opsForUser(userId).call(registerToken, {
      provider: "expo",
      token,
      deviceId: options.deviceId,
      platform,
      revision,
      locale: options.getLocale?.(),
      appVersion: options.appVersion,
    }, { signal }));
    return userId === getUserId();
  }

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
    const handled = () => storage.setItem(responsesKey, JSON.stringify([...seen.slice(-63), responseId]));
    const mine = getUserId() === push.recipientId;
    const action = kind.actions?.find(({ id }) => id === response.actionIdentifier);
    if (mine && action) {
      // Handled once the server has answered: a press made offline is still there
      // when the phone hands it over again, and the key keeps it to one write.
      await opsForUser(push.recipientId).call(action.operation, action.input(push.data), {
        idempotencyKey: `push:${encodeURIComponent(id)}:${encodeURIComponent(action.id)}`,
      });
      await handled();
      return;
    }
    await handled();
    if (!mine) return;
    if (response.actionIdentifier === n.DEFAULT_ACTION_IDENTIFIER) {
      const path = kind.route?.(push.data);
      if (isInAppPath(path)) options.navigate(path);
    }
  });

  return {
    syncCategories,
    registerForPush: () => {
      const userId = getUserId();
      return serialize(() => register(false, userId));
    },
    requestPermission: () => {
      const userId = getUserId();
      return serialize(() => register(true, userId));
    },
    unregister: (leavingUserId) => serialize(async () => {
      if (platform === "web" || !projectId) return;
      const identity = getUserId();
      if (identity !== null && identity !== leavingUserId) return;
      const saved = await registration();
      if (!saved && leavingUserId === undefined) {
        // Nothing says whose this phone was. If it may notify, it is made nobody's.
        await register(false, null);
        return;
      }
      if (!saved || saved.userId === null || (leavingUserId !== undefined && saved.userId !== leavingUserId)) return;
      await release(saved, identity);
    }),
    dismissForeign: async () => {
      const n = await notifications();
      if (!n?.getPresentedNotificationsAsync || !n.dismissNotificationAsync) return;
      for (const { request } of await n.getPresentedNotificationsAsync()) {
        const owner = taggedRecipient(request.identifier);
        const foreign = owner === null ? !isNotificationFor(getUserId(), request.content.data) : owner !== getUserId();
        if (foreign) await n.dismissNotificationAsync(request.identifier);
      }
    },
    nextRevision,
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
