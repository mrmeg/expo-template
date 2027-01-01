/** @jest-environment node */
import { defineOperation } from "@mrmeg/ops";
import * as z from "zod";
import { createPushClient, type NotificationsModule, type NotificationResponse, type PushClientOptions } from "./client";
import { defineNotification, isInAppPath, notificationAction, renderNotification } from "./kinds";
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
  route: ({ id }) => id,
  actions: [notificationAction<Data, typeof mark>({ id: "mark", title: "Mark", operation: mark, input: ({ id }) => ({ id }) })],
  androidChannel: { id: "tasks", name: "Tasks" },
});

function setup() {
  const values = new Map<string, string>();
  const call = jest.fn<Promise<object>, [unknown, unknown]>(async () => ({}));
  const signedInClient = jest.fn<ReturnType<PushClientOptions["opsForUser"]>, [string | null]>(() => ({ call }) as ReturnType<PushClientOptions["opsForUser"]>);
  const navigate = jest.fn();
  let granted = false;
  let userId: string | null = "alice";
  let currentToken = "ExpoPushToken[alice-token]";
  const remove = jest.fn();
  const last = jest.fn<NotificationResponse | null, []>(() => null);
  const notifications = {
    DEFAULT_ACTION_IDENTIFIER: "tap",
    AndroidImportance: { DEFAULT: 3, LOW: 2 },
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
    options, notifications, call, navigate, signedInClient, last, remove,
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
  expect(call).toHaveBeenCalledWith(registerToken, expect.objectContaining({ token: "ExpoPushToken[alice-token]" }));
  rotateToken();
  signIn(null);
  await client.unregister("alice");
  expect(call).toHaveBeenLastCalledWith(unregisterToken, { provider: "expo", token: "ExpoPushToken[alice-token]" });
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
  expect(call).toHaveBeenCalledWith(mark, { id: "task-1" });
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
