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
  setAnalyticsUser: (id: string | null) => mockAnalytics.setUser(id),
}));
jest.mock("@/client/lib/devtools", () => ({ logDev: jest.fn() }));

const QUEUE = "expo-analytics:queue";
/** Whose the stored queue is. */
const storedOwner = () => (JSON.parse(stored.get(QUEUE) ?? "null") as { owner: string } | null)?.owner;
/** What a provider hands out: a JWT that names its user. */
const jwtFor = (userId: string) => `h.${btoa(JSON.stringify({ sub: userId })).replace(/=+$/, "")}.s`;
const userOf = (authorization: string | undefined) =>
  authorization && `Bearer ${JSON.parse(atob(authorization.split(".")[1]!)).sub}`;
const SCREEN = { screen: "tasks" } as const;
const realFetch = globalThis.fetch;

let online: boolean;
let token: string | null;
let stored: Map<string, string>;
/** The disk refuses removals, or everything. */
let broken: "" | "removals" | "writes";
/** Who each delivered request spoke for, and how many events it carried. */
let delivered: [string | undefined, number][];

/** What a launch of the app makes. */
function launch() {
  const storage: KeyValueStorage = {
    getItem: async (key) => stored.get(key) ?? null,
    setItem: async (key, value) => {
      if (broken === "writes") throw new Error("disk full");
      stored.set(key, value);
    },
    removeItem: async (key) => {
      if (broken) throw new Error("disk busy");
      stored.delete(key);
    },
  };
  mockAnalytics = createLazyTracker({
    isEnabled: () => true,
    // As createTracker.ts does.
    load: async ({ owner }) => {
      const owned = await owner.restore(storage);
      return createTracker<ClientEvents>({
        ...trackerOptions(() => {}, owner),
        onError: () => {},
        platform: "ios",
        storage: owned,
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
  broken = "";
  delivered = [];
  useAuthStore.setState({ user: null, state: "unauthenticated" });
  launch();
  setAuthTokenGetter(async () => token && jwtFor(token));
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    if (!online) throw new Error("offline");
    const { authorization, Authorization } = init.headers as Record<string, string | undefined>;
    delivered.push([userOf(Authorization ?? authorization), JSON.parse(String(init.body)).events.length]);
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
  expect(stored.get(QUEUE) ?? "").not.toContain("screen_viewed");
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
  expect(stored.get(QUEUE) ?? "").not.toContain("screen_viewed");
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
  expect(storedOwner()).toBe("a");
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
  expect(storedOwner()).toBe("b");
});

it("a session that ended while the app was closed drops it at launch", async () => {
  await relaunchWithQueueOfA();
  mockCurrentUser = async () => null;
  await readSession();
  await jest.advanceTimersByTimeAsync(3_000);
  expect(stored.has(QUEUE)).toBe(false);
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

it.each(["removals", "writes"] as const)("what storage would not let go (%s) is still its owner's", async (failure) => {
  await openTheApp();
  online = false;
  await jest.advanceTimersByTimeAsync(0);
  broken = failure;
  signIn("b");
  await later();
  // The app is killed, and B opens it again.
  jest.clearAllTimers();
  broken = "";
  launch();
  mockAnalytics.start();
  await jest.advanceTimersByTimeAsync(3_000);
  useAuthStore.setState({ user: null, state: "unauthenticated" });
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer b", 1]]);
});

it("a queue with no owner beside it is nobody's to send", async () => {
  await openTheApp();
  online = false;
  await jest.advanceTimersByTimeAsync(0);
  const { queue } = JSON.parse(stored.get(QUEUE)!) as { queue: string };
  jest.clearAllTimers();
  stored.set(QUEUE, queue);
  launch();
  mockAnalytics.start();
  await signBInAndUseIt();
  expect(delivered).toEqual([["Bearer b", 1]]);
});

it("the next person's token does not send them before the store knows that person", async () => {
  await openTheApp();
  token = "b";
  await later();
  expect(delivered).toEqual([]);
  signIn("b");
  mockAnalytics.track("undo_pressed", SCREEN);
  await later();
  expect(delivered).toEqual([["Bearer b", 1]]);
});

it("a session that expires signs the person out, says why, and no older read brings them back", async () => {
  let answer: (user: { userId: string; username: string }) => void = () => {};
  mockCurrentUser = () => new Promise((resolve) => (answer = resolve));
  const read = readSession();
  await jest.advanceTimersByTimeAsync(0);
  mockEmit({ type: "sessionExpired" });
  answer({ userId: "a", username: "a" });
  await read;
  expect(useAuthStore.getState()).toMatchObject({
    user: null,
    state: "unauthenticated",
    error: "errors.sessionExpired",
    isInitializing: false,
  });
});
