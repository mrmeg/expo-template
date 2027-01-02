/**
 * Opening the app without signal: a session that could not be read opens the app
 * as the person last signed in here, and the first good read settles it. Jest
 * resolves the native `lastUser`, over the AsyncStorage mock.
 */
import type { AuthClient } from "../provider";

const mockGetAuthClient = jest.fn();
jest.mock("../provider", () => ({ getAuthClient: () => mockGetAuthClient() }));
jest.mock("@/client/lib/devtools", () => ({ logDev: jest.fn() }));

const ADA = { userId: "user_1", username: "ada", email: "ada@example.com" };
const KEY = "auth.last-user.v1";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The app as a new process, on the same device storage. */
function launch(read: () => Promise<typeof ADA | null>) {
  jest.resetModules();
  jest.doMock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: device }));
  const client = { init: async () => {}, getCurrentUser: read, onAuthChange: () => () => {}, signOut: async () => {} };
  mockGetAuthClient.mockResolvedValue(client as unknown as AuthClient);
  return jest.requireActual<typeof import("../stores/authStore")>("../stores/authStore");
}

const storage = new Map<string, string>();
const device = {
  getItem: async (key: string) => storage.get(key) ?? null,
  setItem: async (key: string, value: string) => void storage.set(key, value),
  removeItem: async (key: string) => void storage.delete(key),
};

const unread = () => Promise.reject(new Error("Network request failed"));

beforeEach(() => storage.clear());

describe("restoreLastUser", () => {
  it("opens as the last person when the session cannot be read, and says it is unread", async () => {
    const first = launch(async () => ADA);
    await first.initAuth();
    await first.useAuthStore.getState().initialize();
    await settle();
    expect(JSON.parse(storage.get(KEY)!)).toEqual(ADA);

    const second = launch(unread);
    await second.initAuth();
    await second.useAuthStore.getState().initialize();
    await second.useAuthStore.getState().restoreLastUser();
    expect(second.useAuthStore.getState()).toMatchObject({ user: ADA, state: "authenticated", sessionUnread: true });
    await settle();
    expect(storage.has(KEY)).toBe(true);
  });

  it("does nothing when the read said that nobody is signed in, and forgets the last person", async () => {
    storage.set(KEY, JSON.stringify(ADA));
    const { initAuth, useAuthStore } = launch(async () => null);
    await initAuth();
    await useAuthStore.getState().initialize();
    await useAuthStore.getState().restoreLastUser();
    expect(useAuthStore.getState()).toMatchObject({ user: null, state: "unauthenticated", sessionUnread: false });
    await settle();
    expect(storage.has(KEY)).toBe(false);
  });

  it("ends a restored session as soon as a quiet read finds it over, without passing through loading", async () => {
    storage.set(KEY, JSON.stringify(ADA));
    let read: () => Promise<typeof ADA | null> = unread;
    const { initAuth, useAuthStore } = launch(() => read());
    await initAuth();
    await useAuthStore.getState().initialize();
    await useAuthStore.getState().restoreLastUser();
    const states: string[] = [];
    useAuthStore.subscribe(({ state }) => states.push(state));
    read = async () => null;
    await useAuthStore.getState().initialize({ force: true, quiet: true });
    expect(states).not.toContain("loading");
    expect(useAuthStore.getState()).toMatchObject({ user: null, state: "unauthenticated", sessionUnread: false });
  });

  it("opens as the last person while the read hangs, and lets the read settle it", async () => {
    storage.set(KEY, JSON.stringify(ADA));
    let answer!: (user: typeof ADA | null) => void;
    const { initAuth, useAuthStore } = launch(() => new Promise((resolve) => (answer = resolve)));
    await initAuth();
    const read = useAuthStore.getState().initialize({ force: true });
    await settle();
    await useAuthStore.getState().restoreLastUser();
    expect(useAuthStore.getState().state).toBe("loading");
    await useAuthStore.getState().restoreLastUser({ whileReading: true });
    expect(useAuthStore.getState()).toMatchObject({ user: ADA, state: "authenticated", sessionUnread: true });
    answer(ADA);
    await read;
    expect(useAuthStore.getState()).toMatchObject({ state: "authenticated", sessionUnread: false });
  });

  it("a quiet read that another quiet one joins stays quiet; a loud one is heard", async () => {
    storage.set(KEY, JSON.stringify(ADA));
    const { initAuth, useAuthStore } = launch(unread);
    await initAuth();
    await useAuthStore.getState().initialize();
    await useAuthStore.getState().restoreLastUser();
    const states: string[] = [];
    useAuthStore.subscribe(({ state }) => states.push(state));
    const { initialize } = useAuthStore.getState();
    await Promise.all([initialize({ force: true, quiet: true }), initialize({ force: true, quiet: true })]);
    expect(states).not.toContain("loading");
    await Promise.all([initialize({ force: true, quiet: true }), initialize({ force: true }), initialize({ force: true, quiet: true })]);
    expect(states).toContain("loading");
  });

  it("restores nobody after a sign-out", async () => {
    storage.set(KEY, JSON.stringify(ADA));
    const { initAuth, useAuthStore } = launch(unread);
    await initAuth();
    await useAuthStore.getState().initialize();
    await useAuthStore.getState().signOut();
    await useAuthStore.getState().restoreLastUser();
    expect(useAuthStore.getState().user).toBeNull();
    await settle();
    expect(storage.has(KEY)).toBe(false);
  });

  it("ignores a saved entry it cannot read", async () => {
    storage.set(KEY, "{not json");
    const { initAuth, useAuthStore } = launch(unread);
    await initAuth();
    await useAuthStore.getState().initialize();
    await useAuthStore.getState().restoreLastUser();
    expect(useAuthStore.getState().state).toBe("unauthenticated");
  });
});
