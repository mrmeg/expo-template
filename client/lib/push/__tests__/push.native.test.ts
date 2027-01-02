/** The app's push client: off without an EAS project, and one person's device never serves the next. */
import i18next from "i18next";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const mockExtra: { eas?: { projectId: string } } = {};
const mockToken = { current: "" };
const mockOffline = { current: false };
/** What the next calls wait for, in order, before they answer or fail. */
const mockAnswers: Promise<void>[] = [];
const mockCalls: { name: string; auth: string | null; body: Record<string, unknown> }[] = [];
const mockNotifications = {
  DEFAULT_ACTION_IDENTIFIER: "default",
  AndroidImportance: { LOW: 2, DEFAULT: 3, HIGH: 4 },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: "ExponentPushToken[abc]" })),
  setNotificationCategoryAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(() => null),
  getPresentedNotificationsAsync: jest.fn(async (): Promise<unknown[]> => []),
  dismissNotificationAsync: jest.fn(async () => {}),
};

jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { version: "1.0.0", extra: mockExtra } } }));
jest.mock("expo-notifications", () => mockNotifications);
jest.mock("expo-crypto", () => ({ randomUUID: () => "device-1" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/client/lib/api/authToken", () => ({ getAuthToken: async () => mockToken.current || undefined }));
jest.mock("@/client/lib/ops/client", () => {
  const { createAppOpsClient } = jest.requireActual("@/client/lib/ops/client");
  return {
    createAppOpsClient: (options: object) => createAppOpsClient({
      ...options,
      retries: 0,
      fetch: async (url: string, init: RequestInit) => {
        if (mockOffline.current) throw new TypeError("Network request failed");
        mockCalls.push({
          name: url.replace(/^\/api\/ops\//, ""),
          auth: new Headers(init.headers).get("authorization"),
          body: JSON.parse(String(init.body)),
        });
        await mockAnswers.shift();
        return Response.json({ data: { ok: true }, journalId: null });
      },
    }),
  };
});

const jwt = (sub: string) => `h.${btoa(JSON.stringify({ sub }))}.s`;
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const load = () => {
  let push!: typeof import("../index.native");
  jest.isolateModules(() => { push = require("../index.native"); });
  return push;
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockCalls.length = 0;
  mockAnswers.length = 0;
  mockExtra.eas = { projectId: "project" };
  mockOffline.current = false;
  mockToken.current = jwt("alice");
  mockNotifications.getExpoPushTokenAsync.mockResolvedValue({ data: "ExponentPushToken[abc]" });
  mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
  mockNotifications.requestPermissionsAsync.mockResolvedValue({ granted: true });
  await AsyncStorage.clear();
});

test("without an EAS project nothing loads, asks or calls", async () => {
  delete mockExtra.eas;
  const push = load();
  push.preparePush();
  push.setPushUser("alice");
  push.startPush()();
  await settle();
  expect(await push.pushPermission()).toBe("unavailable");
  expect(await push.requestPushPermission()).toBe("unavailable");
  expect(await push.pushDeviceId()).toBeUndefined();
  expect(mockNotifications.setNotificationHandler).not.toHaveBeenCalled();
  expect(mockCalls).toEqual([]);
});

test("signing in never asks: without permission the device is not registered", async () => {
  mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
  const push = load();
  push.setPushUser("alice");
  await settle();
  expect(mockNotifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(mockCalls).toEqual([]);
  expect(await push.pushPermission()).toBe("ask");
});

test("a device that may notify is registered for its person, and released with their session before sign-out", async () => {
  const push = load();
  push.setPushUser("alice");
  await settle();
  expect(mockCalls).toMatchObject([{ name: "push.registerToken", auth: `Bearer ${jwt("alice")}`, body: { deviceId: "device-1" } }]);
  await push.releasePush();
  expect(mockCalls[1]).toMatchObject({ name: "push.unregisterToken", auth: `Bearer ${jwt("alice")}` });
});

test("a session that ended by itself releases the device signed out", async () => {
  const push = load();
  push.setPushUser("alice");
  await settle();
  push.setPushUser(null);
  await settle();
  expect(mockCalls[1]).toMatchObject({ name: "push.unregisterToken", auth: null });
});

test("a token of someone else's session registers nobody", async () => {
  mockToken.current = jwt("bob");
  const push = load();
  push.setPushUser("alice");
  await settle();
  expect(mockCalls).toEqual([]);
});

test("an offline sign-out is finished by the next launch, signed out", async () => {
  const push = load();
  push.setPushUser("alice");
  await settle();
  mockOffline.current = true;
  await push.releasePush();
  push.setPushUser(null);
  await settle();
  mockOffline.current = false;
  mockCalls.length = 0;
  const relaunched = load();
  relaunched.setPushUser(null);
  await settle();
  expect(mockCalls).toMatchObject([{ name: "push.unregisterToken", auth: null, body: { token: "ExponentPushToken[abc]" } }]);
  load().setPushUser(null);
  await settle();
  expect(mockCalls).toHaveLength(1);
});

test("the next person is registered although the phone's token changed since the last one", async () => {
  const push = load();
  push.setPushUser("alice");
  await settle();
  mockCalls.length = 0;
  mockToken.current = jwt("bob");
  mockNotifications.getExpoPushTokenAsync.mockResolvedValue({ data: "ExponentPushToken[new]" });
  const relaunched = load();
  relaunched.setPushUser("bob");
  await settle();
  expect(mockCalls).toMatchObject([
    { name: "push.unregisterToken", auth: null, body: { token: "ExponentPushToken[abc]" } },
    { name: "push.registerToken", auth: `Bearer ${jwt("bob")}`, body: { token: "ExponentPushToken[new]" } },
  ]);
});

const notification = (recipientId: string) => ({
  request: { identifier: `for-${recipientId}`, content: { data: { platformPush: { kind: "task.completed", recipientId, data: {} } } } },
});

test("while the app is open, only the signed-in person's notifications show, and a stray one is reported", async () => {
  const push = load();
  push.setPushUser("alice");
  await settle();
  const { handleNotification } = mockNotifications.setNotificationHandler.mock.calls[0]![0] as {
    handleNotification(value: unknown): Promise<{ shouldShowBanner: boolean; shouldShowList: boolean }>;
  };
  expect(await handleNotification(notification("alice"))).toMatchObject({ shouldShowBanner: true, shouldShowList: true });
  expect(mockCalls).toHaveLength(1);
  expect(await handleNotification(notification("bob"))).toMatchObject({ shouldShowBanner: false, shouldShowList: false });
  await settle();
  expect(mockCalls.map(({ name }) => name)).toEqual(["push.registerToken", "push.registerToken"]);
  push.setPushUser(null);
  expect(await handleNotification(notification("alice"))).toMatchObject({ shouldShowBanner: false });
  await settle();
});

type Handler = (value: unknown) => Promise<{ shouldShowBanner: boolean }>;
const handler = () => (mockNotifications.setNotificationHandler.mock.calls.at(-1)![0] as { handleNotification: Handler }).handleNotification;

test("signed out and saved as nobody's, a phone the server still has as someone's is made nobody's again", async () => {
  const push = load();
  push.setPushUser("alice");
  await settle();
  await push.releasePush();
  push.setPushUser(null);
  await settle();
  mockCalls.length = 0;
  expect(await handler()(notification("alice"))).toMatchObject({ shouldShowBanner: false });
  await settle();
  expect(mockCalls).toMatchObject([{ name: "push.registerToken", auth: null, body: { deviceId: "device-1" } }]);
});

test("a notification that arrives before the session is read waits for it", async () => {
  const push = load();
  push.preparePush();
  const shown = handler()(notification("alice"));
  await settle();
  push.setPushUser("alice");
  expect(await shown).toMatchObject({ shouldShowBanner: true });
  await settle();
});

test("the last person's notifications leave the lock screen with them", async () => {
  mockNotifications.getPresentedNotificationsAsync.mockResolvedValue([notification("alice")]);
  const push = load();
  push.setPushUser("alice");
  await settle();
  expect(mockNotifications.dismissNotificationAsync).not.toHaveBeenCalled();
  push.setPushUser(null);
  await settle();
  expect(mockNotifications.dismissNotificationAsync).toHaveBeenCalledWith("for-alice");
  mockNotifications.getPresentedNotificationsAsync.mockResolvedValue([]);
});

test("a failed registration is not called on, and is tried again by itself", async () => {
  const later = jest.spyOn(global, "setTimeout");
  mockOffline.current = true;
  const push = load();
  const changed = jest.fn();
  push.onPushChange(changed);
  push.setPushUser("alice");
  await settle();
  expect(await push.pushPermission()).toBe("unregistered");
  expect(changed).toHaveBeenCalledTimes(1);
  mockOffline.current = false;
  const again = later.mock.calls.find(([, ms]) => ms === 5_000)![0] as () => void;
  later.mockRestore();
  again();
  await settle();
  expect(mockCalls.map(({ name }) => name)).toEqual(["push.registerToken"]);
  expect(await push.pushPermission()).toBe("granted");
  expect(changed).toHaveBeenCalledTimes(2);
});

describe("while the app is open", () => {
  const listeners: ((state: string) => void)[] = [];
  const comeBack = async () => {
    for (const listener of listeners) listener("active");
    await settle();
  };
  beforeEach(() => {
    listeners.length = 0;
    jest.spyOn(AppState, "addEventListener").mockImplementation(((_type: string, listener: (state: string) => void) => {
      listeners.push(listener);
      return { remove: () => {} };
    }) as never);
  });

  /** The module registry is fresh per load, so its AppState and i18next are not the ones above. */
  const loadWithAppState = () => {
    let push!: typeof import("../index.native");
    let language!: typeof i18next;
    jest.isolateModules(() => {
      jest.doMock("react-native", () => ({ AppState, Platform: { OS: "ios" } }));
      language = require("i18next").default ?? require("i18next");
      push = require("../index.native");
      jest.dontMock("react-native");
    });
    return { push, language };
  };

  test("permission given in the system's settings registers the device on return, once", async () => {
    mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    const { push } = loadWithAppState();
    push.setPushUser("alice");
    const stop = push.startPush();
    await settle();
    expect(mockCalls).toEqual([]);
    mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
    await comeBack();
    await comeBack();
    expect(mockCalls.map(({ name }) => name)).toEqual(["push.registerToken"]);
    stop();
  });

  test("another language in Settings is told to the server", async () => {
    const { push, language } = loadWithAppState();
    await language.init({ lng: "en", resources: {} });
    push.setPushUser("alice");
    const stop = push.startPush();
    await settle();
    await language.changeLanguage("es");
    await settle();
    expect(mockCalls.map(({ body }) => body.locale)).toEqual(["en", "es"]);
    stop();
  });

  test("coming back during a sign-out does not register the person who is leaving", async () => {
    const { push } = loadWithAppState();
    push.setPushUser("alice");
    const stop = push.startPush();
    await settle();
    await push.releasePush();
    await comeBack();
    expect(mockCalls.map(({ name }) => name)).toEqual(["push.registerToken", "push.unregisterToken"]);
    stop();
  });

  test("a registration that succeeds does not hide a newer one that failed", async () => {
    const later = jest.spyOn(global, "setTimeout");
    const { push, language } = loadWithAppState();
    await language.init({ lng: "en", resources: {} });
    let answer!: () => void;
    mockAnswers.push(new Promise((resolve) => { answer = resolve; }), Promise.reject(new TypeError("Network request failed")));
    push.setPushUser("alice");
    const stop = push.startPush();
    await settle();
    await language.changeLanguage("es");
    answer();
    await settle();
    expect(mockCalls.map(({ body }) => body.locale)).toEqual(["en", "es"]);
    expect(await push.pushPermission()).toBe("unregistered");
    const again = later.mock.calls.find(([, ms]) => ms === 5_000)![0] as () => void;
    later.mockRestore();
    again();
    await settle();
    expect(mockCalls.map(({ body }) => body.locale)).toEqual(["en", "es", "es"]);
    expect(await push.pushPermission()).toBe("granted");
    stop();
  });
});
