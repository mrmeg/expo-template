/** @jest-environment node */
import { defineOperation } from "@mrmeg/ops";
import * as z from "zod";
import { notificationTag } from "./channels";
import { createPushClient, type NotificationsModule, type NotificationResponse, type PushClientOptions } from "./client";
import { defineNotification, isInAppPath, isNotificationFor, notificationAction, renderNotification } from "./kinds";
import { registerToken, unregisterToken } from "./operations";
import { inQuietHours } from "./server/quietHours";

const mark = defineOperation({
  name: "todo.mark", title: "Mark a task", kind: "update", access: "user", openWorld: false,
  input: z.object({ id: z.string() }), output: z.object({}),
});
type Data = { id: string };
const kind = defineNotification<Data>({
  kind: "task-completed",
  strings: { en: { title: "Done", body: "Task {id}" }, es: { title: "Listo", body: "{id} {miss}" } },
  push: "full",
  route: ({ id }) => id,
  actions: [notificationAction<Data, typeof mark>({ id: "mark", title: "Mark", operation: mark, input: ({ id }) => ({ id }) })],
  androidChannel: { id: "tasks", name: "Tasks" },
});

function setup() {
  const values = new Map<string, string>();
  const call = jest.fn<Promise<object>, [unknown, unknown, unknown?]>(async () => ({}));
  const signedInClient = jest.fn<ReturnType<PushClientOptions["opsForUser"]>, [string | null]>(() => ({ call }) as ReturnType<PushClientOptions["opsForUser"]>);
  const navigate = jest.fn();
  let granted = false;
  let userId: string | null = "alice";
  let currentToken = "ExpoPushToken[alice-token]";
  const remove = jest.fn();
  const last = jest.fn<NotificationResponse | null, []>(() => null);
  const notifications = {
    DEFAULT_ACTION_IDENTIFIER: "tap",
    AndroidImportance: { HIGH: 4, DEFAULT: 3, LOW: 2 },
    getPermissionsAsync: async () => ({ granted }),
    requestPermissionsAsync: jest.fn(async () => ({ granted: (granted = true) })),
    getExpoPushTokenAsync: async () => ({ data: currentToken }),
    setNotificationCategoryAsync: jest.fn(async () => {}),
    setNotificationChannelAsync: jest.fn(async () => {}),
    addNotificationResponseReceivedListener: jest.fn(() => ({ remove })),
    getLastNotificationResponse: last,
  } satisfies NotificationsModule;
  const options: PushClientOptions = {
    platform: "android", projectId: "test", deviceId: "device",
    getUserId: () => userId, opsForUser: signedInClient, kinds: [kind], navigate,
    loadNotifications: () => notifications,
    storage: {
      getItem: async (key) => values.get(key) ?? null,
      setItem: async (key, value) => { values.set(key, value); },
      removeItem: async (key) => { values.delete(key); },
    },
  };
  return {
    values, options, notifications, call, navigate, signedInClient, last, remove,
    signIn: (id: string | null) => { userId = id; },
    rotateToken: () => { currentToken = "ExpoPushToken[replacement]"; },
  };
}

function response(deliveryId: string, actionIdentifier = "tap", id = "/tasks/1", recipientId = "alice"): NotificationResponse {
  return {
    actionIdentifier,
    notification: {
      request: { identifier: deliveryId, content: { data: { platformPush: { kind: kind.kind, recipientId, deliveryId, data: { id } } } } },
    },
  };
}

test("localizes exact tags or the base language and substitutes only own scalar fields", () => {
  expect(renderNotification(kind, { id: 7 }, "ES-mx")).toEqual({ title: "Listo", body: "7 " });
  expect(renderNotification(kind, { id: { hidden: true } }, "de-DE")).toEqual({ title: "Done", body: "Task " });
});

test("quiet hours span midnight and match both DST repeats and the spring jump", () => {
  const hours = { start: "22:00", end: "07:00", timeZone: "America/New_York" };
  expect(inQuietHours(new Date("2026-11-01T01:59:00Z"), hours)).toBe(false);
  expect(inQuietHours(new Date("2026-11-01T02:00:00Z"), hours)).toBe(true);
  expect(inQuietHours(new Date("2026-11-01T12:00:00Z"), hours)).toBe(false);
  const repeated = { ...hours, start: "01:00", end: "02:00" };
  expect(inQuietHours(new Date("2026-11-01T05:30:00Z"), repeated)).toBe(true);
  expect(inQuietHours(new Date("2026-11-01T06:30:00Z"), repeated)).toBe(true);
  const skipped = { ...hours, start: "02:00", end: "03:00" };
  expect(inQuietHours(new Date("2026-03-08T06:59:00Z"), skipped)).toBe(false);
  expect(inQuietHours(new Date("2026-03-08T07:00:00Z"), skipped)).toBe(false);
  expect(inQuietHours(new Date(), { ...hours, end: hours.start })).toBe(false);
});

test("sets up channels and categories, and requests permission only on demand", async () => {
  const { options, notifications, call, signIn, rotateToken } = setup();
  const client = createPushClient(options);
  expect(await client.registerForPush()).toBe(false);
  expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith("notifications-passive", {
    name: "Quiet notifications", importance: 2, sound: null,
  });
  expect(notifications.setNotificationCategoryAsync).toHaveBeenCalledWith("task_2dcompleted", [{
    identifier: "mark", buttonTitle: "Mark", options: { opensAppToForeground: true },
  }]);
  expect(await client.requestPermission()).toBe(true);
  expect(call).toHaveBeenCalledWith(registerToken, expect.objectContaining({ token: "ExpoPushToken[alice-token]" }), expect.anything());
  rotateToken();
  signIn(null);
  await client.unregister("alice");
  expect(call).toHaveBeenLastCalledWith(
    unregisterToken, expect.objectContaining({ provider: "expo", token: "ExpoPushToken[alice-token]", deviceId: "device" }), expect.anything(),
  );
});

test("opens a cold-start tap once across remounts and rejects foreign actions and external routes", async () => {
  const { options, last, navigate, call, signedInClient, signIn, remove } = setup();
  last.mockReturnValue(response("cold"));
  const stop = createPushClient(options).start();
  await new Promise((resolve) => setImmediate(resolve));
  stop();
  const client = createPushClient(options);
  const cleanup = client.start();
  await new Promise((resolve) => setImmediate(resolve));
  expect(remove).toHaveBeenCalledTimes(1);
  expect(navigate.mock.calls).toEqual([["/tasks/1"]]);
  await client.handleResponse(response("external", "tap", "//elsewhere.test"));
  expect(navigate).toHaveBeenCalledTimes(1);
  await client.handleResponse(response("valid-action", "mark", "task-1"));
  expect(call).toHaveBeenCalledWith(mark, { id: "task-1" }, expect.anything());
  expect(signedInClient).toHaveBeenLastCalledWith("alice");
  signIn("bob");
  await client.handleResponse(response("foreign-action", "mark", "task-2"));
  expect(call).toHaveBeenCalledTimes(1);
  cleanup();
});

test("a tap does not wait for a registration that hangs", async () => {
  const { options, notifications, navigate } = setup();
  notifications.getPermissionsAsync = () => new Promise(() => {});
  const client = createPushClient(options);
  void client.registerForPush();
  await client.handleResponse(response("tap-while-registering"));
  expect(navigate).toHaveBeenCalledWith("/tasks/1");
});

test("rejects route escapes and stays idle on web", async () => {
  const { options, call, navigate } = setup();
  const load = jest.fn();
  const web = createPushClient({ ...options, platform: "web", loadNotifications: load });
  expect(isInAppPath("/tasks/one?tab=details#item")).toBe(true);
  for (const path of ["https://example.test/x", "/\\external.test", "/%2fexternal.test", "/%5cfoo", "/%0dfoo", "/bad%xx"]) {
    expect(isInAppPath(path)).toBe(false);
  }
  expect(await web.requestPermission()).toBe(false);
  await web.registerForPush();
  await web.handleResponse(response("cold"));
  await web.unregister("alice");
  web.start()();
  expect(load).not.toHaveBeenCalled();
  expect(call).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
});

const revisionOf = (call: jest.Mock, n: number) => (call.mock.calls[n]![1] as { revision: number }).revision;
const savedOwner = (values: Map<string, string>) => (JSON.parse(values.get("expo-platform:test:registration")!) as { userId: string | null }).userId;

test("a release that answers after the next person registered leaves their registration alone", async () => {
  const { options, notifications, call, signIn, values } = setup();
  await notifications.requestPermissionsAsync();
  const first = createPushClient(options);
  await first.registerForPush();
  signIn(null);
  let answer!: () => void;
  call.mockImplementationOnce(() => new Promise((resolve) => { answer = () => resolve({}); }));
  const late = first.unregister();
  while (call.mock.calls.length < 2) await new Promise((resolve) => setImmediate(resolve));
  signIn("bob");
  // Another launch over the same storage.
  expect(await createPushClient(options).registerForPush()).toBe(true);
  answer();
  await late;
  expect(savedOwner(values)).toBe("bob");
  const register = call.mock.calls.findLastIndex(([operation]) => operation === registerToken);
  expect(revisionOf(call, register)).toBeGreaterThan(revisionOf(call, 1));
});

test("a registration whose answer was lost is still released", async () => {
  const { options, notifications, call, signIn, values } = setup();
  await notifications.requestPermissionsAsync();
  call.mockRejectedValueOnce(new Error("connection lost"));
  await expect(createPushClient(options).registerForPush()).rejects.toThrow("connection lost");
  signIn(null);
  await createPushClient(options).unregister();
  expect(call).toHaveBeenLastCalledWith(unregisterToken, expect.objectContaining({ token: "ExpoPushToken[alice-token]" }), expect.anything());
  expect(savedOwner(values)).toBeNull();
  await createPushClient(options).unregister();
  expect(call).toHaveBeenCalledTimes(2);
});

test("signed out with nothing saved, a phone that may notify is made nobody's, once", async () => {
  const { options, notifications, call, signedInClient, signIn } = setup();
  signIn(null);
  await createPushClient(options).unregister();
  expect(call).not.toHaveBeenCalled();
  await notifications.requestPermissionsAsync();
  await createPushClient(options).unregister();
  await createPushClient(options).unregister();
  expect(call.mock.calls.map(([operation]) => operation)).toEqual([registerToken]);
  expect(signedInClient).toHaveBeenLastCalledWith(null);
});

test("the last person is released although the next one's phone token cannot be read", async () => {
  const { options, notifications, call, signIn, values } = setup();
  await notifications.requestPermissionsAsync();
  await createPushClient(options).registerForPush();
  signIn("bob");
  notifications.getExpoPushTokenAsync = async () => { throw new Error("Expo is down"); };
  await expect(createPushClient(options).registerForPush()).rejects.toThrow("Expo is down");
  expect(call.mock.calls.map(([operation]) => operation)).toEqual([registerToken, unregisterToken]);
  expect(savedOwner(values)).toBeNull();
});

test("a request that hangs is given up, and the release behind it goes out", async () => {
  const { options, notifications, call, signIn } = setup();
  await notifications.requestPermissionsAsync();
  jest.useFakeTimers({ doNotFake: ["setImmediate", "nextTick", "queueMicrotask"] });
  try {
    call.mockImplementationOnce(() => new Promise(() => {}));
    const client = createPushClient(options);
    const stuck = expect(client.registerForPush()).rejects.toThrow("timed out");
    while (!call.mock.calls.length) await new Promise((resolve) => setImmediate(resolve));
    signIn(null);
    const release = client.unregister();
    await jest.advanceTimersByTimeAsync(10_000);
    await stuck;
    expect((call.mock.calls[0]![2] as { signal: AbortSignal }).signal.aborted).toBe(true);
    await release;
    expect(call).toHaveBeenLastCalledWith(unregisterToken, expect.anything(), expect.anything());
  } finally {
    jest.useRealTimers();
  }
});

test("a notification is for its recipient only; someone else's are taken off the screen", async () => {
  const { options, notifications, signIn } = setup();
  const alices = response("one").notification;
  const local = { request: { identifier: "local", content: { data: {} } } };
  expect(isNotificationFor("alice", alices.request.content.data)).toBe(true);
  for (const user of ["bob", null, undefined]) expect(isNotificationFor(user, alices.request.content.data)).toBe(false);
  expect(isNotificationFor(null, local.request.content.data)).toBe(true);
  const dismissNotificationAsync = jest.fn(async () => {});
  options.loadNotifications = () => ({ ...notifications, getPresentedNotificationsAsync: async () => [alices, local], dismissNotificationAsync });
  const client = createPushClient(options);
  await client.dismissForeign();
  expect(dismissNotificationAsync).not.toHaveBeenCalled();
  signIn("bob");
  await client.dismissForeign();
  expect(dismissNotificationAsync.mock.calls).toEqual([["one"]]);
});

test("Android's own drawing of a push keeps no data: its tag says whose it is", async () => {
  const { options, notifications, signIn } = setup();
  // As expo-notifications names what Firebase drew while the app was in the background.
  const drawn = (tag: string) => ({
    request: { identifier: `expo-notifications://foreign_notifications?tag=${encodeURIComponent(tag)}&id=0`, content: { data: { "android.title": "Done" } } },
  });
  const alices = drawn(notificationTag("alice/1", "one"));
  const bobs = drawn(notificationTag("bob", "two"));
  const others = [drawn("player"), { request: { identifier: "expo-notifications://foreign_notifications?id=7", content: { data: {} } } }];
  const dismissNotificationAsync = jest.fn(async () => {});
  options.loadNotifications = () => ({ ...notifications, getPresentedNotificationsAsync: async () => [alices, bobs, ...others], dismissNotificationAsync });
  const client = createPushClient(options);
  signIn("bob");
  await client.dismissForeign();
  expect(dismissNotificationAsync.mock.calls).toEqual([[alices.request.identifier]]);
  signIn(null);
  dismissNotificationAsync.mockClear();
  await client.dismissForeign();
  expect(dismissNotificationAsync.mock.calls).toEqual([[alices.request.identifier], [bobs.request.identifier]]);
});

test("an action that failed runs when the phone hands it over again, once, under one key", async () => {
  const { options, call } = setup();
  call.mockRejectedValueOnce(new Error("offline"));
  const press = response("pressed", "mark", "task-1");
  await expect(createPushClient(options).handleResponse(press)).rejects.toThrow("offline");
  const relaunched = createPushClient(options);
  await relaunched.handleResponse(press);
  await relaunched.handleResponse(press);
  expect(call).toHaveBeenCalledTimes(2);
  const keys = call.mock.calls.map(([, , rest]) => (rest as { idempotencyKey: string }).idempotencyKey);
  expect(keys[0]).toMatch(/^[\w:.-]{8,128}$/);
  expect(keys[1]).toBe(keys[0]);
});

test("a channel with a time-sensitive kind is made for banners: Android lets nothing raise it later", async () => {
  const { options, notifications } = setup();
  const urgent = defineNotification({
    kind: "alarm", strings: { en: { title: "Alarm", body: "Now" } }, urgency: "time-sensitive", androidChannel: { id: "alarms", name: "Alarms" },
  });
  await createPushClient({ ...options, kinds: [urgent, kind] }).syncCategories();
  expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith("alarms", { name: "Alarms", importance: 4 });
  expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith("tasks", { name: "Tasks", importance: 3 });
});

test("a kind whose words quote data must say what the push may show", () => {
  const strings = { en: { title: "Done", body: "{title}" } };
  expect(() => defineNotification({ kind: "quoting", strings })).toThrow("needs `push`");
  expect(() => defineNotification({ kind: "quoting", strings, push: { strings: {} } })).toThrow("localized strings");
  expect(defineNotification({ kind: "quoting", strings, push: { strings: { en: { title: "Done", body: "" } } } }).kind).toBe("quoting");
});

test("every revision is above the last, for the app's own tokens too and with the clock set back", async () => {
  const { options, notifications, call, values } = setup();
  await notifications.requestPermissionsAsync();
  const clock = jest.spyOn(Date, "now").mockReturnValue(1_000);
  try {
    values.set("expo-platform:test:registration", JSON.stringify({ userId: "alice", token: "ExpoPushToken[alice-token]", revision: 999 }));
    clock.mockReturnValue(5);
    const client = createPushClient(options);
    await client.registerForPush();
    clock.mockReturnValue(10);
    const own = await Promise.all([client.nextRevision(), client.nextRevision()]);
    await createPushClient(options).registerForPush();
    expect([revisionOf(call, 0), ...own, revisionOf(call, 1)]).toEqual([1_000, 1_001, 1_002, 1_003]);
  } finally {
    clock.mockRestore();
  }
});
