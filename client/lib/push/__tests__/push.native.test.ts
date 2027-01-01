/** The app's push client: off without an EAS project, and one person's device never serves the next. */
import i18next from "i18next";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const mockExtra: { eas?: { projectId: string } } = {};
const mockToken = { current: "" };
const mockOffline = { current: false };
const mockCalls: { name: string; auth: string | null; body: Record<string, unknown> }[] = [];
const mockNotifications = {
  DEFAULT_ACTION_IDENTIFIER: "default",
  AndroidImportance: { LOW: 2, DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: "ExponentPushToken[abc]" })),
  setNotificationCategoryAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(() => null),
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
});
