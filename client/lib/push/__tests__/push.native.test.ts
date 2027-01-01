/** The app's push client: off without an EAS project, and one person's device never serves the next. */
import AsyncStorage from "@react-native-async-storage/async-storage";

const mockExtra: { eas?: { projectId: string } } = {};
const mockToken = { current: "" };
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
  mockToken.current = jwt("alice");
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
