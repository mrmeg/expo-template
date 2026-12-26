/**
 * An error reporter whose SDK loads late, so it costs nothing at first paint and
 * loses nothing that is thrown before it arrives.
 *
 * The app passes `load`, which imports its SDK and starts it with its own
 * options (`client/lib/sentry.web.ts`). This module owns the waiting:
 *
 * - `setup` loads the SDK once the browser is idle.
 * - `use` runs a call against the SDK, and loads it at once if need be: an error
 *   is a good reason to fetch it.
 * - What happens before the SDK is up is kept in order and replayed: `use` calls,
 *   and errors from the global `error` and `unhandledrejection` events.
 * - A load that fails is tried again at a later call or error. The chunk is a
 *   network request, so it fails offline and after a deploy that removed it, and
 *   that is when a page has the most to report.
 */

/** What is kept while there is no SDK. The first ones, which are closest to the cause. */
export const MAX_WAITING = 20;

/** The least time between a load that failed and the next try, so an error in a loop does not become a request in a loop. */
export const RETRY_AFTER_MS = 5_000;

export interface ReporterSdk {
  captureException: (error: unknown) => unknown;
}

export interface LazyReporterOptions<Sdk extends ReporterSdk> {
  /** False without a DSN and on the server: then nothing here does anything. Read at every call. */
  isEnabled: () => boolean;
  /** Imports the SDK, initializes it and returns it. Called again if it rejects. */
  load: () => Promise<Sdk>;
  /** The latest the idle load may start, in milliseconds. Default 3000. */
  idleTimeoutMs?: number;
  /** Told of a load that failed or a call that threw. Default: nothing. */
  onProblem?: (problem: unknown) => void;
}

export interface LazyReporter<Sdk extends ReporterSdk> {
  /** Call once at startup. Later calls do nothing. */
  setup: () => void;
  /** Runs `call` with the SDK, now or once it has loaded. Never throws. */
  use: (call: (sdk: Sdk) => void) => void;
}

export function createLazyReporter<Sdk extends ReporterSdk>({
  isEnabled,
  load,
  idleTimeoutMs = 3000,
  onProblem = () => {},
}: LazyReporterOptions<Sdk>): LazyReporter<Sdk> {
  let isSetUp = false;
  let isLoading = false;
  let failedAt = -Infinity;
  let sdk: Sdk | null = null;
  let waiting: ((sdk: Sdk) => void)[] = [];
  let stopListening: (() => void) | null = null;

  function run(call: (sdk: Sdk) => void, loaded: Sdk): void {
    try {
      call(loaded);
    } catch (problem) {
      onProblem(problem);
    }
  }

  async function start(): Promise<void> {
    if (sdk || isLoading || Date.now() - failedAt < RETRY_AFTER_MS) return;
    isLoading = true;
    try {
      const loaded = await load();
      sdk = loaded;
      // The SDK listens for itself from here on.
      stopListening?.();
      const calls = waiting;
      waiting = [];
      for (const call of calls) run(call, loaded);
    } catch (problem) {
      failedAt = Date.now();
      onProblem(problem);
    } finally {
      isLoading = false;
    }
  }

  function keep(call: (sdk: Sdk) => void): void {
    if (waiting.length < MAX_WAITING) waiting.push(call);
  }

  function use(call: (sdk: Sdk) => void): void {
    if (!isEnabled()) return;
    if (sdk) {
      run(call, sdk);
      return;
    }
    keep(call);
    void start();
  }

  function setup(): void {
    if (isSetUp || !isEnabled()) return;
    isSetUp = true;

    let idleLoadStarted = false;
    const keepError = (error: unknown) => {
      keep((loaded) => loaded.captureException(error));
      // Before the idle load an early error waits with the page; after it, the
      // SDK is missing because the load failed.
      if (idleLoadStarted) void start();
    };
    const onError = (event: ErrorEvent) => keepError(event.error ?? event.message);
    const onRejection = (event: PromiseRejectionEvent) => keepError(event.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    stopListening = () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      stopListening = null;
    };

    const startIdle = () => {
      idleLoadStarted = true;
      void start();
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(startIdle, { timeout: idleTimeoutMs });
    } else {
      setTimeout(startIdle, Math.min(idleTimeoutMs, 1500));
    }
  }

  return { setup, use };
}
