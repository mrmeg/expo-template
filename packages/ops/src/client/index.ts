/**
 * `@mrmeg/ops/client`: call operations over HTTP from the app.
 *
 * Runs in Hermes and browsers, so it uses only `fetch`, `setTimeout`,
 * `encodeURIComponent` and JSON: no Node APIs, no `URL`/`URLSearchParams`
 * (partial in React Native), no `AbortSignal.timeout`, and `crypto` only when
 * it exists.
 */
import { refusalMessage, type AnyOperation, type CodesOf, type InputOf, type OutputOf } from "../operation";
import { OpError, UNREACHABLE, UNREACHABLE_MESSAGE, type BuiltinCode } from "../errors";
import {
  DEFAULT_BASE_PATH,
  HEADERS,
  ROUTES,
  awaitingConfirmation,
  type AwaitingConfirmation,
  type PendingConfirmation,
} from "../wire";

/** Every code a caller of `C` can see from this client. */
export type ClientCode<C> = CodesOf<C> | BuiltinCode | typeof UNREACHABLE;

export type SafeResult<C extends AnyOperation> =
  | { readonly status: "done"; readonly data: OutputOf<C>; readonly journalId: string | null; readonly replayed: boolean }
  | { readonly status: "awaiting_confirmation"; readonly journalId: string; readonly message: string }
  | { readonly status: "refused"; readonly error: OpError<ClientCode<C>> };

/** A definition that asks for confirmation outside the app may answer "awaiting confirmation" instead of its output. */
export type CallResult<C extends AnyOperation> = C extends { readonly confirm: "outside-app" }
  ? OutputOf<C> | AwaitingConfirmation
  : OutputOf<C>;

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface OpsClientOptions {
  /** Server origin, e.g. `https://api.example.com`. */
  baseUrl: string;
  /** Default `/api/ops`. */
  basePath?: string;
  /** Bearer token for the signed-in user; null when signed out. */
  getToken?: () => string | null | undefined | Promise<string | null | undefined>;
  fetch?: FetchLike;
  /** Sent as `X-App-Version`. */
  appVersion?: string;
  /** Sent as `X-App-Platform` (`ios`, `android`, `web`). */
  platform?: string;
  /** Parse every result through the definition's output schema. For development and tests. */
  validateOutput?: boolean;
  /**
   * How long one try may take, reading the token included, before it counts as
   * a network failure. Default: no limit, so a request on a weak signal hangs
   * for as long as the system lets it.
   */
  timeoutMs?: number;
  /** Retries after a network failure or a 502/503/504. Default 2. */
  retries?: number;
  retryDelayMs?: (attempt: number) => number;
  /** Default: `crypto.randomUUID` when present, else `crypto.getRandomValues`, else `Math.random`. */
  generateKey?: () => string;
  /**
   * Called once, the first time any call is refused `update_required` (this
   * app version is below the minimum for its platform): show the update
   * screen. The call itself is still refused. `app.config` is never refused
   * this way, so read `updateUrl` from it.
   */
  onUpdateRequired?: () => void;
}

export interface ClientCallOptions {
  /** Reuse a key across your own retries (a resubmitted form). The client makes one per call otherwise. */
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface OpsClient {
  call<C extends AnyOperation>(definition: C, input: InputOf<C>, options?: ClientCallOptions): Promise<CallResult<C>>;
  safeCall<C extends AnyOperation>(definition: C, input: InputOf<C>, options?: ClientCallOptions): Promise<SafeResult<C>>;
  undo(journalId: string): Promise<{ data: unknown; journalId: string | null }>;
  approve<C extends AnyOperation>(definition: C, journalId: string): Promise<OutputOf<C>>;
  decline(journalId: string): Promise<void>;
  pending(): Promise<PendingConfirmation[]>;
}

/** A fresh idempotency key. */
export function newIdempotencyKey(): string {
  const cryptoLike = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (typeof cryptoLike?.randomUUID === "function") return cryptoLike.randomUUID();
  if (typeof cryptoLike?.getRandomValues === "function") {
    const bytes = cryptoLike.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  // Uniqueness, not secrecy, is what a key needs; this is the last resort.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

const RETRY_STATUSES = new Set([502, 503, 504]);

interface Answer {
  status: number;
  body: unknown;
  replayed: boolean;
}

function isAbort(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === "AbortError";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function aborted(): Error {
  const error = new Error("The call was aborted");
  error.name = "AbortError";
  return error;
}

/** `work`, or an `AbortError` as soon as the signal says so: reading a token cannot be stopped, only left. */
function unlessAborted<T>(work: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return work;
  if (signal.aborted) {
    void work.catch(() => undefined);
    return Promise.reject(aborted());
  }
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(aborted());
    signal.addEventListener("abort", stop);
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

export function createOpsClient(options: OpsClientOptions): OpsClient {
  const base = options.baseUrl.replace(/\/+$/, "") + (options.basePath ?? DEFAULT_BASE_PATH).replace(/\/+$/, "");
  const retries = options.retries ?? 2;
  const retryDelay = options.retryDelayMs ?? ((attempt: number) => Math.floor(Math.random() * 250 * 2 ** (attempt - 1)));
  const makeKey = options.generateKey ?? newIdempotencyKey;
  const doFetch: FetchLike = options.fetch ?? ((url, init) => fetch(url, init));
  // One client per app process, so once per client is once per process.
  let updateRequiredSent = false;

  /** The caller's signal, and `timeoutMs` from now. */
  function attemptSignal(outer: AbortSignal | undefined) {
    if (options.timeoutMs === undefined) return { signal: outer, timedOut: () => false, clear: () => undefined };
    const controller = new AbortController();
    let late = false;
    const stop = () => controller.abort();
    if (outer?.aborted) stop();
    outer?.addEventListener("abort", stop);
    const timer = setTimeout(() => {
      late = true;
      stop();
    }, options.timeoutMs);
    return {
      signal: controller.signal as AbortSignal | undefined,
      timedOut: () => late,
      clear: () => {
        clearTimeout(timer);
        outer?.removeEventListener("abort", stop);
      },
    };
  }

  function noticeUpdateRequired(answer: Answer): void {
    if (updateRequiredSent || answer.status !== 426 || !options.onUpdateRequired) return;
    const code = (answer.body as { error?: { code?: unknown } } | null)?.error?.code;
    if (code !== "update_required") return;
    updateRequiredSent = true;
    try {
      options.onUpdateRequired();
    } catch {
      // The app's callback failing must not change what the call answers.
    }
  }

  async function request(
    method: "GET" | "POST",
    path: string,
    init: { body?: unknown; key?: string; auth: boolean; signal?: AbortSignal },
  ): Promise<Answer> {
    const headers: Record<string, string> = { accept: "application/json" };
    if (init.body !== undefined) headers["content-type"] = "application/json";
    if (init.key) headers[HEADERS.idempotencyKey] = init.key;
    if (options.appVersion) headers[HEADERS.appVersion] = options.appVersion;
    if (options.platform) headers[HEADERS.platform] = options.platform;
    const withToken = init.auth ? options.getToken : undefined;
    let tokenRead = false;
    let tokenFailed = false;
    const body = init.body === undefined ? undefined : JSON.stringify(init.body);
    // One key for every attempt: a retried write the server already committed replays its stored result.
    for (let attempt = 1; ; attempt++) {
      let response: Response;
      const attemptEnd = attemptSignal(init.signal);
      try {
        if (withToken && !tokenRead) {
          const token = await unlessAborted(Promise.resolve(withToken()), attemptEnd.signal).catch((error: unknown) => {
            // A failing token source is the app's error, as before; only running out of time is the network's.
            if (attemptEnd.timedOut()) throw error;
            tokenFailed = true;
            throw error;
          });
          tokenRead = true;
          if (token) headers.authorization = `Bearer ${token}`;
        }
        response = await unlessAborted(doFetch(`${base}/${path}`, { method, headers, body, signal: attemptEnd.signal }), attemptEnd.signal);
      } catch (error) {
        attemptEnd.clear();
        if (tokenFailed || init.signal?.aborted || (isAbort(error) && !attemptEnd.timedOut())) throw error;
        if (attempt <= retries) {
          await sleep(retryDelay(attempt));
          continue;
        }
        throw new OpError(UNREACHABLE, { cause: String(error) }, UNREACHABLE_MESSAGE);
      }
      if (RETRY_STATUSES.has(response.status) && attempt <= retries) {
        attemptEnd.clear();
        await sleep(retryDelay(attempt));
        continue;
      }
      let parsed: unknown = null;
      try {
        parsed = await unlessAborted(response.json(), attemptEnd.signal);
      } catch (error) {
        if (init.signal?.aborted) throw error;
        // The answer began and never ended: whether it was a yes is unknown.
        if (attemptEnd.timedOut()) throw new OpError(UNREACHABLE, { cause: String(error) }, UNREACHABLE_MESSAGE);
        parsed = null;
      } finally {
        attemptEnd.clear();
      }
      const answer: Answer = { status: response.status, body: parsed, replayed: response.headers.get(HEADERS.replayed) === "true" };
      noticeUpdateRequired(answer);
      return answer;
    }
  }

  function refusalFrom(answer: Answer, definition?: AnyOperation): OpError {
    const error = (answer.body as { error?: { code?: unknown; message?: unknown; details?: unknown } } | null)?.error;
    if (error && typeof error.code === "string") {
      const message = typeof error.message === "string" ? error.message : refusalMessage(definition, error.code);
      return new OpError(error.code, error.details, message);
    }
    return new OpError("internal", { status: answer.status }, "The server sent an answer this app doesn't understand. Update the app and try again.");
  }

  async function safeCall<C extends AnyOperation>(definition: C, input: InputOf<C>, callOptions: ClientCallOptions = {}): Promise<SafeResult<C>> {
    const refused = (error: OpError): SafeResult<C> => ({ status: "refused", error: error as OpError<ClientCode<C>> });
    const checked = definition.input.safeParse(input);
    if (!checked.success) return refused(new OpError("invalid_input", { issues: checked.error.issues }));

    let answer: Answer;
    try {
      if (definition.kind === "read") {
        // A cacheable public read carries no token, so a shared cache may hold it.
        const auth = !(definition.access === "public" && definition.cache);
        const query = input === undefined ? "" : `?input=${encodeURIComponent(JSON.stringify(input))}`;
        answer = await request("GET", `${definition.name}${query}`, { auth, signal: callOptions.signal });
      } else {
        const key = callOptions.idempotencyKey ?? makeKey();
        answer = await request("POST", definition.name, { body: input ?? {}, key, auth: true, signal: callOptions.signal });
      }
    } catch (error) {
      if (error instanceof OpError) return refused(error);
      throw error;
    }

    if (answer.status === 202) {
      const body = answer.body as { journalId: string; message: string };
      return { status: "awaiting_confirmation", journalId: body.journalId, message: body.message };
    }
    if (answer.status !== 200) return refused(refusalFrom(answer, definition));
    const body = answer.body as { data?: unknown; journalId?: string | null } | null;
    // Not this server's answer: a Wi-Fi network's sign-in page, say. A write must not look saved.
    if (typeof body !== "object" || body === null || !("data" in body || "journalId" in body)) return refused(refusalFrom(answer, definition));
    let data = body.data;
    if (options.validateOutput) {
      const parsed = definition.output.safeParse(data);
      if (!parsed.success) {
        return refused(
          new OpError("internal", { reason: "output_mismatch", issues: parsed.error.issues }, `The answer to ${definition.name} did not match its definition.`),
        );
      }
      data = parsed.data;
    }
    return { status: "done", data: data as OutputOf<C>, journalId: body.journalId ?? null, replayed: answer.replayed };
  }

  async function journalStep(route: string, journalId: string): Promise<Answer> {
    const answer = await request("POST", route, { body: { journalId }, key: makeKey(), auth: true });
    if (answer.status !== 200) throw refusalFrom(answer);
    return answer;
  }

  return {
    safeCall,
    async call<C extends AnyOperation>(definition: C, input: InputOf<C>, callOptions?: ClientCallOptions): Promise<CallResult<C>> {
      const result = await safeCall(definition, input, callOptions);
      if (result.status === "refused") throw result.error;
      if (result.status === "awaiting_confirmation") return awaitingConfirmation(result.journalId, result.message) as CallResult<C>;
      return result.data as CallResult<C>;
    },
    async undo(journalId) {
      const body = (await journalStep(ROUTES.undo, journalId)).body as { data: unknown; journalId: string | null };
      return { data: body.data, journalId: body.journalId };
    },
    async approve<C extends AnyOperation>(definition: C, journalId: string): Promise<OutputOf<C>> {
      const body = (await journalStep(ROUTES.approve, journalId)).body as { data: unknown };
      return body.data as OutputOf<C>;
    },
    async decline(journalId) {
      await journalStep(ROUTES.decline, journalId);
    },
    async pending() {
      const answer = await request("GET", ROUTES.pending, { auth: true });
      if (answer.status !== 200) throw refusalFrom(answer);
      return (answer.body as { data: PendingConfirmation[] }).data;
    },
  };
}

export { OpError, UNREACHABLE } from "../errors";
export { isAwaitingConfirmation, type AwaitingConfirmation, type PendingConfirmation } from "../wire";
export * from "./offline";
