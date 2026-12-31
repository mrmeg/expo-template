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

/** What the provider answers: a user, null for no session, or an error when it cannot tell. */
let mockCurrentUser: () => Promise<{ userId: string; username: string } | null>;
let mockEmit: (event: AuthChangeEvent) => void = () => {};
jest.mock("../provider", () => ({
  getAuthClient: async () => ({
    init: async () => {},
    signOut: async () => {},
    getCurrentUser: () => mockCurrentUser(),
    onAuthChange: (listener: (event: AuthChangeEvent) => void) => {
      mockEmit = listener;
    },
  }),
}));
let mockAnalytics: ReturnType<typeof createLazyTracker>;
jest.mock("@/client/lib/analytics", () => ({
  resetAnalytics: () => mockAnalytics.reset(),
  discardAnalytics: () => mockAnalytics.discard(),
  setAnalyticsUser: (id: string | null) => mockAnalytics.setUser(id),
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
    // As createTracker.ts does.
    load: async ({ owner }) => {
      await owner.restore(storage);
      return createTracker<ClientEvents>({
        ...trackerOptions(() => {}, owner),
        onError: () => {},
        platform: "ios",
        storage,
      });
    },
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
  useAuthStore.setState({ user: null, state: "unauthenticated" });
  launch();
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

async function openTheApp() {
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
  await openTheApp();
  await useAuthStore.getState().signOut();
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer a", 1], ["Bearer b", 1]]);
});

it("signs out offline: they are dropped", async () => {
  await openTheApp();
  online = false;
  expect(stored.get(QUEUE)).toContain("screen_viewed");
  await useAuthStore.getState().signOut();
  expect(stored.has(QUEUE)).toBe(false);
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer b", 1]]);
});

it.each(["signedOut", "sessionExpired"] as const)("the provider reports %s: they are dropped", async (type) => {
  await openTheApp();
  online = false;
  mockEmit({ type });
  token = null;
  await jest.advanceTimersByTimeAsync(0);
  expect(stored.has(QUEUE)).toBe(false);
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer b", 1]]);
});

it("someone else signs in over them: they are dropped", async () => {
  await openTheApp();
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer b", 1]]);
});

it("signs out before the tracker loads: what an earlier launch stored is dropped", async () => {
  await openTheApp();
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

/** A left `screen_viewed` unsent, and the app was closed. The next launch starts signed out. */
async function relaunchWithQueueOfA() {
  await openTheApp();
  online = false;
  await jest.advanceTimersByTimeAsync(0);
  expect(stored.get(QUEUE)).toContain("screen_viewed");
  expect(stored.get("expo-analytics:owner")).toBe("a");
  jest.clearAllTimers();
  mockAnalytics = { ...mockAnalytics, setUser: () => {} };
  useAuthStore.setState({ user: null, state: "unauthenticated" });
  launch();
  token = null;
  mockAnalytics.start();
}
const readSession = () => useAuthStore.getState().initialize({ force: true });
const offline = async () => {
  throw new Error("NetworkError");
};

it("a session that cannot be read for a while loses nothing, and sends nothing anonymously", async () => {
  await openTheApp();
  // The token expired with no network: no token, no user, and no word that the session is over.
  token = null;
  mockCurrentUser = offline;
  await readSession();
  await later();
  expect(stored.get(QUEUE)).toContain("screen_viewed");
  expect(delivered).toEqual([]);

  token = "a";
  await later();
  expect(delivered).toEqual([["Bearer a", 1]]);
});

it("the same across a relaunch: the queue waits for its owner", async () => {
  await relaunchWithQueueOfA();
  mockCurrentUser = offline;
  await readSession();
  online = true;
  await later();
  expect(delivered).toEqual([]);
  signIn("a");
  await later();
  expect(delivered).toEqual([["Bearer a", 1]]);
});

it("someone else signing in after a relaunch does not send it", async () => {
  await relaunchWithQueueOfA();
  mockCurrentUser = offline;
  await readSession();
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer b", 1]]);
  expect(stored.get("expo-analytics:owner")).toBe("b");
});

it("a session that ended while the app was closed drops it at launch", async () => {
  await relaunchWithQueueOfA();
  mockCurrentUser = async () => null;
  await readSession();
  await jest.advanceTimersByTimeAsync(3_000);
  expect(stored.has(QUEUE)).toBe(false);
  expect(stored.has("expo-analytics:owner")).toBe(false);
  // Signed out, events go out as nobody's.
  online = true;
  mockAnalytics.track("undo_pressed", SCREEN);
  await later();
  expect(delivered).toEqual([[undefined, 1]]);
});

it("a failed redirect sign-in drops nothing", async () => {
  await openTheApp();
  mockEmit({ type: "signInFailed" });
  await later();
  expect(delivered).toEqual([["Bearer a", 1]]);
});
