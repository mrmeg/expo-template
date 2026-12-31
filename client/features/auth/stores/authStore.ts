import { create } from "zustand";
import { getAuthClient } from "../provider";
import { rememberSignedIn } from "./sessionHint";
import { forgetLastUser, readLastUser, rememberLastUser } from "./lastUser";
import { resetAnalytics, setAnalyticsUser } from "@/client/lib/analytics";
import { logDev } from "@/client/lib/devtools";

export interface User {
  userId: string;
  username: string;
  email?: string;
}

export type AuthState = "loading" | "authenticated" | "unauthenticated";

export interface InitializeOptions {
  /**
   * Bypass the 2s throttle. For callers that know the session just changed — a
   * provider sign-in event, the end of a sign-in flow, startup — where a
   * throttled no-op would leave the store showing the previous state (a
   * signed-in user shown as signed out). A forced call that finds a read in
   * flight queues one more read after it, since that read may predate the
   * change.
   */
  force?: boolean;
  /**
   * Keep the state as it is while reading. For a re-read nobody asked for, of a
   * session that could not be read before: "loading" would take the page, and
   * what is being typed on it, away.
   */
  quiet?: boolean;
}

interface AuthStore {
  state: AuthState;
  user: User | null;
  pendingVerificationEmail: string | null;
  /** What `AuthScreen` says when it shows: a translation key, or a provider's own words. */
  error: string | null;
  /** The last read could not tell whether there is a session (offline, throttled). */
  sessionUnread: boolean;

  // Internal state for preventing loops
  isInitializing: boolean;
  lastInitializeTime: number;

  // Actions
  /**
   * Re-read the session from the active provider. Concurrent calls join the
   * read in flight, and the returned promise settles once the store holds its
   * result. Unforced calls within 2s of the last read are skipped.
   */
  initialize: (options?: InitializeOptions) => Promise<void>;
  /**
   * After a start that could not read the session (no signal, a token that needs
   * a refresh): open the app as the person last signed in on this device, with
   * what was saved for them. `sessionUnread` stays true until a read succeeds,
   * and the server decides on every request as always. Native only.
   * `whileReading`: do so although the read has not finished; its result counts
   * when it comes.
   */
  restoreLastUser: (options?: { whileReading?: boolean }) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: User | null) => void;
  setState: (state: AuthState) => void;
  setPendingVerificationEmail: (email: string | null) => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

/** Passive re-checks within this window of the last read are skipped. */
const INITIALIZE_THROTTLE_MS = 2000;

/** The session read in flight; concurrent `initialize()` calls join it. */
let inflightInitialize: Promise<void> | null = null;
/** A forced read requested while another was in flight. */
let refreshQueued: "loud" | "quiet" | null = null;
/** Counts the sessions that ended. A read that started before the last one must not bring its user back. */
let sessionsEnded = 0;

export const useAuthStore = create<AuthStore>((set, get) => {
  /** A read that a sign-out or an expiry overtook: what it found is no longer so. */
  function dropRead(): void {
    set(({ state }) => ({
      state: state === "loading" ? "unauthenticated" : state,
      isInitializing: false,
    }));
  }

  async function readSession(quiet: boolean): Promise<void> {
    const endedBefore = sessionsEnded;
    try {
      set({
        ...(quiet ? {} : { state: "loading", error: null }),
        isInitializing: true,
        lastInitializeTime: Date.now(),
      });

      logDev("Initializing auth store...");
      const client = await getAuthClient();
      const user = client ? await client.getCurrentUser() : null;
      logDev("Current user:", user);
      if (endedBefore !== sessionsEnded) return dropRead();

      if (user) {
        set({
          user,
          state: "authenticated",
          error: null,
          sessionUnread: false,
          isInitializing: false,
        });
      } else {
        set({
          user: null,
          state: "unauthenticated",
          error: null,
          sessionUnread: false,
          isInitializing: false,
        });
        // Certain now, also when the store had no user to lose: a session that
        // ended while the app was closed.
        setAnalyticsUser(null);
      }
    } catch (error) {
      // The session could not be read, which does not end it: whoever was here still is.
      logDev("Could not read the session:", error);
      if (endedBefore !== sessionsEnded) return dropRead();
      set(({ user }) => ({
        state: user ? "authenticated" : "unauthenticated",
        error: null,
        sessionUnread: true,
        isInitializing: false,
      }));
    }
  }

  async function runInitialize(quiet: boolean): Promise<void> {
    try {
      await readSession(quiet);
    } finally {
      inflightInitialize = null;
    }

    if (refreshQueued) {
      const next = refreshQueued;
      refreshQueued = null;
      await get().initialize({ force: true, quiet: next === "quiet" });
    }
  }

  return {
    state: "loading",
    user: null,
    pendingVerificationEmail: null,
    error: null,
    sessionUnread: false,

    // Internal state for preventing loops
    isInitializing: false,
    lastInitializeTime: 0,

    initialize: (options) => {
      const force = options?.force === true;

      if (inflightInitialize) {
        // Quiet only if everybody who asked meanwhile was.
        if (force) refreshQueued = options?.quiet === true && refreshQueued !== "loud" ? "quiet" : "loud";
        logDev("Auth initialization already in progress, joining it...");
        return inflightInitialize;
      }

      if (!force && Date.now() - get().lastInitializeTime < INITIALIZE_THROTTLE_MS) {
        logDev("Auth initialization throttled, skipping...");
        return Promise.resolve();
      }

      inflightInitialize = runInitialize(options?.quiet === true);
      return inflightInitialize;
    },

    restoreLastUser: async (options) => {
      const mayRestore = () => {
        const { sessionUnread, state } = get();
        return (sessionUnread && state === "unauthenticated") || (options?.whileReading === true && state === "loading");
      };
      if (!mayRestore()) return;
      const endedBefore = sessionsEnded;
      const last = await readLastUser();
      if (last && mayRestore() && endedBefore === sessionsEnded) set({ user: last, state: "authenticated", sessionUnread: true });
    },

    signOut: async () => {
      try {
        set({ state: "loading", error: null });
        const client = await getAuthClient();
        // While the token still works: the last events belong to this person.
        await resetAnalytics();
        await client?.signOut();
        sessionsEnded += 1;
        set({
          user: null,
          state: "unauthenticated",
          error: null,
          sessionUnread: false,
          pendingVerificationEmail: null,
        });
      } catch (error) {
        console.error("Sign out error:", error);
        set({
          state: "unauthenticated",
          sessionUnread: false,
          error: error instanceof Error ? error.message : "Sign out failed",
        });
      }
    },

    setUser: (user) => {
      set({
        user,
        state: user ? "authenticated" : "unauthenticated",
        error: null,
        sessionUnread: false,
      });
    },

    setState: (state) => set({ state }),

    setPendingVerificationEmail: (email) => set({ pendingVerificationEmail: email }),

    setError: (error) => set({ error }),

    reset: () =>
      set({
        state: "unauthenticated",
        user: null,
        pendingVerificationEmail: null,
        error: null,
      }),
  };
});

type DeletedListener = (userId: string) => Promise<unknown>;
const deletedListeners = new Set<DeletedListener>();

/** Whoever keeps something for a person on this device deletes it with their account. */
export function onAccountDeleted(listener: DeletedListener): () => void {
  deletedListeners.add(listener);
  return () => {
    deletedListeners.delete(listener);
  };
}

export async function accountDeleted(userId: string): Promise<void> {
  await Promise.allSettled([...deletedListeners].map((listener) => listener(userId)));
}

// Lazy provider change-listener setup
let authListenerInitialized = false;

export async function initAuth() {
  if (authListenerInitialized) return;
  authListenerInitialized = true;

  // What the next page load may draw before it has read the session.
  useAuthStore.subscribe(({ state }, previous) => {
    if (state !== previous.state && state !== "loading") rememberSignedIn(state === "authenticated");
  });
  // However they came or left, one person's unsent events must not go out with another's token.
  useAuthStore.subscribe(({ user }, { user: before }) => {
    if (before?.userId !== user?.userId) setAnalyticsUser(user?.userId ?? null);
  });

  // Who to open the app as when a later start cannot read the session. Forgotten
  // only once it is certain that nobody is signed in.
  useAuthStore.subscribe(({ state, user, sessionUnread }) => {
    if (sessionUnread || state === "loading") return;
    if (state === "authenticated" && user) rememberLastUser(user);
    else forgetLastUser();
  });

  const client = await getAuthClient();
  if (!client) return;
  await client.init();

  client.onAuthChange((event) => {
    const { initialize, setUser, setError } = useAuthStore.getState();
    logDev("Auth change event:", event.type);

    switch (event.type) {
    case "signedIn":
      // Defer briefly: providers can emit before the session is queryable.
      // Forced: the event is proof the session changed, so neither the
      // throttle nor a read already in flight (which may predate the
      // sign-in) may swallow this refresh. Clerk restoring a session after a
      // startup timeout arrives here within the throttle window.
      setTimeout(() => {
        const { state, sessionUnread } = useAuthStore.getState();
        if (state !== "authenticated") void initialize({ force: true });
        else if (sessionUnread) void initialize({ force: true, quiet: true });
      }, 500);
      break;

    case "signedOut":
      sessionsEnded += 1;
      setUser(null);
      break;

    case "sessionExpired":
      sessionsEnded += 1;
      setUser(null);
      // Also when the store had not read who it was.
      setAnalyticsUser(null);
      setError("errors.sessionExpired");
      break;

    case "signInFailed":
      setError("errors.signInUnfinished");
      break;
    }
  });
}
