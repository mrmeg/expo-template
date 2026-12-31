/**
 * One person's unsent events never go out as the next one. The real auth store,
 * lazy tracker, transport and package tracker; only the network, the storage
 * and the auth provider are fakes.
 */
import { createTracker, type KeyValueStorage } from "@mrmeg/expo-analytics";

import type { ClientEvents } from "@/core/analytics/events";
import { setAuthTokenGetter } from "@/client/lib/api/authToken";
import { createLazyTracker } from "@/client/lib/analytics/lazyTracker";
import { trackerOptions } from "@/client/lib/analytics/transport";

import type { AuthChangeEvent } from "../provider/types";
import { initAuth, useAuthStore } from "../stores/authStore";

let mockEmit: (event: AuthChangeEvent) => void = () => {};
jest.mock("../provider", () => ({
  getAuthClient: async () => ({
    init: async () => {},
    signOut: async () => {},
    onAuthChange: (listener: (event: AuthChangeEvent) => void) => {
      mockEmit = listener;
    },
  }),
}));
let mockAnalytics: ReturnType<typeof createLazyTracker>;
jest.mock("@/client/lib/analytics", () => ({
  resetAnalytics: () => mockAnalytics.reset(),
  discardAnalytics: () => mockAnalytics.discard(),
}));
jest.mock("@/client/lib/devtools", () => ({ logDev: jest.fn() }));

const QUEUE = "expo-analytics:queue";
const SCREEN = { screen: "tasks" } as const;
const realFetch = globalThis.fetch;

let online: boolean;
let token: string | null;
let stored: Map<string, string>;
/** Who each delivered request spoke for, and how many events it carried. */
let delivered: [string | undefined, number][];

/** What a launch of the app makes. */
function launch() {
  const storage: KeyValueStorage = {
    getItem: async (key) => stored.get(key) ?? null,
    setItem: async (key, value) => void stored.set(key, value),
    removeItem: async (key) => void stored.delete(key),
  };
  mockAnalytics = createLazyTracker({
    isEnabled: () => true,
    load: async () =>
      createTracker<ClientEvents>({ ...trackerOptions(() => {}), onError: () => {}, platform: "ios", storage }),
  });
}
const signIn = (userId: string) => {
  token = userId;
  useAuthStore.getState().setUser({ userId, username: userId });
};
/** Long enough for every retry and interval. */
const later = () => jest.advanceTimersByTimeAsync(15 * 60_000);

beforeAll(async () => {
  await initAuth();
});
beforeEach(() => {
  jest.useFakeTimers();
  online = true;
  stored = new Map();
  delivered = [];
  launch();
  useAuthStore.setState({ user: null, state: "unauthenticated" });
  setAuthTokenGetter(async () => token);
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    if (!online) throw new Error("offline");
    const { authorization, Authorization } = init.headers as Record<string, string | undefined>;
    delivered.push([Authorization ?? authorization, JSON.parse(String(init.body)).events.length]);
    return { status: 200 };
  }) as unknown as typeof fetch;
  signIn("a");
});
afterEach(() => {
  jest.useRealTimers();
  globalThis.fetch = realFetch;
  setAuthTokenGetter(null);
});

async function useTheApp() {
  mockAnalytics.start();
  await jest.advanceTimersByTimeAsync(3_000);
  mockAnalytics.track("screen_viewed", SCREEN);
  await jest.advanceTimersByTimeAsync(0);
}
async function signBInAndUseIt() {
  online = true;
  signIn("b");
  mockAnalytics.track("undo_pressed", SCREEN);
  await later();
}

it("signs out online: the last events go out as the person leaving", async () => {
  await useTheApp();
  await useAuthStore.getState().signOut();
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer a", 1], ["Bearer b", 1]]);
});

it("signs out offline: they are dropped", async () => {
  await useTheApp();
  online = false;
  expect(stored.get(QUEUE)).toContain("screen_viewed");
  await useAuthStore.getState().signOut();
  expect(stored.has(QUEUE)).toBe(false);
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer b", 1]]);
});

it.each(["signedOut", "sessionExpired"] as const)("the provider reports %s: they are dropped", async (type) => {
  await useTheApp();
  online = false;
  mockEmit({ type });
  token = null;
  await jest.advanceTimersByTimeAsync(0);
  expect(stored.has(QUEUE)).toBe(false);
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer b", 1]]);
});

it("someone else signs in over them: they are dropped", async () => {
  await useTheApp();
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer b", 1]]);
});

it("signs out before the tracker loads: what an earlier launch stored is dropped", async () => {
  await useTheApp();
  online = false;
  await jest.advanceTimersByTimeAsync(0);
  expect(stored.get(QUEUE)).toContain("screen_viewed");

  // The app is killed: its tracker's timers go with it.
  jest.clearAllTimers();
  launch();
  await useAuthStore.getState().signOut();
  expect(stored.has(QUEUE)).toBe(false);
  delivered = [];
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer b", 1]]);
});
