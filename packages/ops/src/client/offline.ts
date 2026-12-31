/**
 * The offline queue: a write whose definition says `offline: "queue"` is kept
 * on the device while the server cannot be reached, and sent later in order,
 * under the idempotency key it was first sent with.
 *
 * Every item belongs to the person who made it. Only the person passed to
 * `open` is listed or sent; the token is read per request, so `open` also stops
 * a request on its way before anyone else's token can be put on it.
 *
 * Like the client, it uses no Node, DOM or React API: the app passes its
 * storage and its idea of being online, and calls `flush` when the connection
 * returns and when it comes to the foreground.
 */
import { refusalMessage, type AnyOperation, type InputOf } from "../operation";
import { OpError, UNREACHABLE, UNREACHABLE_MESSAGE, isOpError } from "../errors";
import { newIdempotencyKey, type CallResult, type OpsClient } from "./index";

type MaybePromise<T> = T | Promise<T>;

/** AsyncStorage and `localStorage` both fit. */
export interface OfflineStorage {
  getItem(key: string): MaybePromise<string | null>;
  setItem(key: string, value: string): MaybePromise<unknown>;
  removeItem(key: string): MaybePromise<unknown>;
}

export interface QueuedWrite {
  readonly id: string;
  /** The operation's name. */
  readonly name: string;
  readonly input: unknown;
  readonly idempotencyKey: string;
  /** Items in one lane are sent in order; lanes do not wait for each other. */
  readonly lane: string;
  /** When it was made (ISO). */
  readonly createdAt: string;
  /** How often the server failed on it (`internal`). */
  readonly attempts: number;
}

export interface FailedWrite extends QueuedWrite {
  readonly failedAt: string;
  /** Why, as the server said it: the code, its sentence and any details. */
  readonly error: { readonly code: string; readonly message: string; readonly details?: unknown };
}

/** The write was too old to send: the server may no longer know its key, and would do it twice. */
export const EXPIRED = "expired" as const;
export const EXPIRED_MESSAGE = "This waited too long to be sent. Check whether it is still needed, then try again.";
/** `submit` could not keep one more write. Nothing was saved. */
export const QUEUE_FULL = "queue_full" as const;
export const QUEUE_FULL_MESSAGE = "Too many changes are waiting to be sent. Connect to the internet, then try again.";

export interface OfflineState {
  /** Whose items these are; null while nobody is signed in. */
  readonly owner: string | null;
  readonly pending: readonly QueuedWrite[];
  readonly failed: readonly FailedWrite[];
  /** The code that stopped the last sending (`unreachable`, `busy`, `unauthenticated`…), or null. */
  readonly blocked: string | null;
}

export type SubmitResult<C extends AnyOperation> =
  | { readonly queued: false; readonly data: CallResult<C>; readonly journalId: string | null }
  | { readonly queued: true; readonly id: string };

export interface SubmitOptions {
  /** Default: one lane for everything. Name the thing being changed when writes to different things need no order. */
  lane?: string;
  idempotencyKey?: string;
}

export interface OfflineQueue {
  /** Show and send this person's items; null when they sign out. Items of others stay on the device, unseen and unsent. */
  open(owner: string | null): Promise<void>;
  submit<C extends AnyOperation>(definition: C, input: InputOf<C>, options?: SubmitOptions): Promise<SubmitResult<C>>;
  /** Send what waits, now. Call it when the connection returns and when the app comes to the foreground. */
  flush(): Promise<void>;
  /** The same object until something changes (`useSyncExternalStore`). */
  state(): OfflineState;
  pending(): readonly QueuedWrite[];
  failed(): readonly FailedWrite[];
  subscribe(listener: () => void): () => void;
  /** Send a refused write again as it was, after what is waiting. */
  retry(id: string): Promise<void>;
  /** Send it with another input, as a new write. */
  edit(id: string, input: unknown): Promise<void>;
  discard(id: string): Promise<void>;
  /** Delete everything a person has on this device, for example with their account. */
  clear(owner: string): Promise<void>;
}

export interface OfflineQueueOptions {
  client: OpsClient;
  storage: OfflineStorage;
  /** Every operation that may be waiting: an item is stored by name. */
  operations: readonly AnyOperation[];
  isOnline: () => boolean;
  /**
   * What the server took and what it refused in one go. Refetch the reads of
   * both: a refusal often means that the screen shows something old. The sent
   * ones stay in `pending` until this resolves, so a refetch leaves no gap; put
   * them in your cache first, since the refetch may fail.
   */
  onSettled?: (writes: { readonly sent: readonly QueuedWrite[]; readonly refused: readonly QueuedWrite[] }) => MaybePromise<unknown>;
  /** Default `ops-offline:v1:`. */
  prefix?: string;
  /** Without an answer this soon, a new write is queued. Default 10 s. */
  submitTimeoutMs?: number;
  /** The same for a write that is already waiting. Default 30 s. */
  sendTimeoutMs?: number;
  /** Between tries while something waits. Default 2 s, doubling to 60 s. */
  retryDelayMs?: (attempt: number) => number;
  /** Tries on a write the server fails on before it is listed as failed. Default 5. */
  maxAttempts?: number;
  /** Default 28 days, inside the 30 the server remembers a key. */
  maxAgeMs?: number;
  /** Writes one person may have waiting. Default 1000. */
  maxPending?: number;
  /** Runs a change alone among everything sharing the storage: browser tabs (`navigator.locks`). */
  lock?: <T>(task: () => Promise<T>) => Promise<T>;
  now?: () => number;
}

interface Item extends QueuedWrite {
  readonly owner: string;
  readonly failure?: { readonly at: string; readonly error: FailedWrite["error"] };
}

interface IndexEntry {
  readonly id: string;
  readonly owner: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const unreachable = (cause?: unknown) => new OpError(UNREACHABLE, cause === undefined ? undefined : { cause: String(cause) }, UNREACHABLE_MESSAGE);

/** An answer from something in front of the server: down, or a network's own sign-in page. */
function isOutage(error: OpError): boolean {
  const status = (error.details as { status?: unknown } | null | undefined)?.status;
  return error.code === "internal" && typeof status === "number" && (status === 200 || status >= 502);
}

/** The write itself was not looked at. It can only be sent again later. */
function isTransient(error: OpError): boolean {
  return [UNREACHABLE, "busy", "rate_limited", "unauthenticated"].includes(error.code) || isOutage(error);
}

const isPending = (item: Item) => item.failure === undefined;

export function createOfflineQueue(options: OfflineQueueOptions): OfflineQueue {
  const { client, storage, isOnline } = options;
  const prefix = options.prefix ?? "ops-offline:v1:";
  const submitTimeoutMs = options.submitTimeoutMs ?? 10_000;
  const sendTimeoutMs = options.sendTimeoutMs ?? 30_000;
  const retryDelay = options.retryDelayMs ?? ((attempt: number) => Math.min(60_000, 2_000 * 2 ** (attempt - 1)));
  const maxAttempts = options.maxAttempts ?? 5;
  const maxAgeMs = options.maxAgeMs ?? 28 * DAY_MS;
  const maxPending = options.maxPending ?? 1_000;
  const now = options.now ?? Date.now;
  const definitions = new Map<string, AnyOperation>(options.operations.map((definition) => [definition.name, definition]));
  const indexKey = `${prefix}index`;
  const itemKey = (id: string) => `${prefix}item:${id}`;

  let current: string | null = null;
  /** The current owner's items, oldest first. */
  let items: Item[] = [];
  /** Sent, and still shown until `onSettled` is done. */
  let settling: Item[] = [];
  /** Refused since `onSettled` was last told. */
  let refused: Item[] = [];
  let blocked: string | null = null;
  let snapshot: OfflineState = { owner: null, pending: [], failed: [], blocked: null };
  const listeners = new Set<() => void>();

  /** Requests on their way for the current owner; `open` stops them. */
  let requests = new Set<AbortController>();
  let opened: Promise<void> = Promise.resolve();
  let running: Promise<void> | null = null;
  let flushAgain = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let misses = 0;

  const view = ({ owner: _owner, failure: _failure, ...write }: Item): QueuedWrite => write;

  function publish(): void {
    snapshot = {
      owner: current,
      // An item edited while its old text was on its way is both sent and waiting: show what waits.
      pending: [...settling.filter((sent) => !items.some((item) => item.id === sent.id)), ...items.filter(isPending)].map(view),
      failed: items.flatMap((item) => (item.failure ? [{ ...view(item), failedAt: item.failure.at, error: item.failure.error }] : [])),
      blocked,
    };
    for (const listener of [...listeners]) listener();
  }

  // --- storage: one key per item, and an index that gives their order ----------

  let turn: Promise<unknown> = Promise.resolve();
  /** One change at a time: each reads the index, edits it and writes it back. */
  function inTurn<T>(task: () => Promise<T>): Promise<T> {
    const run = turn.then(() => (options.lock ? options.lock(task) : task()));
    turn = run.catch(() => undefined);
    return run;
  }

  async function readIndex(): Promise<IndexEntry[]> {
    const raw = await storage.getItem(indexKey);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as IndexEntry[]).filter((entry) => typeof entry?.id === "string") : [];
    } catch {
      return [];
    }
  }

  const writeIndex = async (index: IndexEntry[]) => {
    await storage.setItem(indexKey, JSON.stringify(index));
  };

  async function readItem(id: string): Promise<Item | null> {
    try {
      const raw = await storage.getItem(itemKey(id));
      const item = raw ? (JSON.parse(raw) as Item) : null;
      return item && typeof item.name === "string" && typeof item.idempotencyKey === "string" ? item : null;
    } catch {
      return null;
    }
  }

  async function load(owner: string): Promise<Item[]> {
    const mine = (await readIndex()).filter((entry) => entry.owner === owner);
    return (await Promise.all(mine.map((entry) => readItem(entry.id)))).filter((item): item is Item => item !== null);
  }

  /** The item as the storage has it, if it is still the write `item` is: an edited one has another key. */
  async function stored(item: Item): Promise<Item | null> {
    if (!(await readIndex()).some((entry) => entry.id === item.id)) return null;
    const there = await readItem(item.id);
    return there?.idempotencyKey === item.idempotencyKey ? there : null;
  }

  /** Keep an item, after all others. It is written before the index names it, so the index never names nothing. */
  async function append(item: Item): Promise<void> {
    await inTurn(async () => {
      await storage.setItem(itemKey(item.id), JSON.stringify(item));
      await writeIndex([...(await readIndex()).filter((entry) => entry.id !== item.id), { id: item.id, owner: item.owner }]);
    });
    if (item.owner !== current) return;
    items = [...items.filter((other) => other.id !== item.id), item];
    publish();
  }

  /** Change an item where it stands, unless another tab sent, discarded or edited it meanwhile. */
  async function update(item: Item): Promise<void> {
    const kept = await inTurn(async () => {
      if (!(await stored(item))) return false;
      await storage.setItem(itemKey(item.id), JSON.stringify(item));
      return true;
    });
    if (!kept) return refresh(item.owner);
    if (item.owner !== current) return;
    items = items.map((other) => (other.id === item.id ? item : other));
    publish();
  }

  async function forget(ids: ReadonlySet<string>): Promise<void> {
    await inTurn(async () => {
      await writeIndex((await readIndex()).filter((entry) => !ids.has(entry.id)));
      for (const id of ids) await storage.removeItem(itemKey(id));
    });
    items = items.filter((item) => !ids.has(item.id));
  }

  /** The server took it. If another tab edited it meanwhile, what is stored now is a new write and stays. */
  async function forgetSent(item: Item): Promise<void> {
    const same = await inTurn(async () => {
      if (!(await stored(item))) return false;
      await writeIndex((await readIndex()).filter((entry) => entry.id !== item.id));
      await storage.removeItem(itemKey(item.id));
      return true;
    });
    if (same) items = items.filter((other) => other.id !== item.id);
    else await refresh(item.owner);
  }

  /** The storage could not be read when this person's items were wanted: they are there, and not in `items`. */
  let unread = false;

  async function refresh(owner: string): Promise<void> {
    const loaded = await inTurn(() => load(owner));
    if (current !== owner) return;
    unread = false;
    items = loaded;
    publish();
  }

  /** Whether the item still waits. Only tabs that share the storage (`lock`) can have changed it unseen. */
  async function stillWaits(item: Item): Promise<boolean> {
    if (!options.lock) return true;
    const there = await inTurn(() => stored(item));
    if (there && isPending(there)) return true;
    await refresh(item.owner);
    return false;
  }

  // --- requests ----------------------------------------------------------------

  async function attempt<C extends AnyOperation>(definition: C, input: InputOf<C>, idempotencyKey: string, timeoutMs: number) {
    const controller = new AbortController();
    const mine = requests;
    mine.add(controller);
    const limit = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await client.safeCall(definition, input, { idempotencyKey, signal: controller.signal });
    } catch (error) {
      if (isOpError(error)) return { status: "refused" as const, error };
      return { status: "refused" as const, error: unreachable(error) };
    } finally {
      clearTimeout(limit);
      mine.delete(controller);
    }
  }

  function fail(item: Item, error: FailedWrite["error"]): Promise<void> {
    refused.push(item);
    return update({ ...item, failure: { at: new Date(now()).toISOString(), error } });
  }

  /** One pass over what waits. Resolves to whether something is left that a later pass could send. */
  async function sendAll(owner: string): Promise<boolean> {
    const held = new Set<string>();
    let stoppedBy: string | null = null;
    while (current === owner && isOnline()) {
      const item = items.find((candidate) => isPending(candidate) && !held.has(candidate.lane));
      if (!item) break;
      if (!(await stillWaits(item)) || current !== owner || !items.includes(item)) continue;
      if (now() - Date.parse(item.createdAt) > maxAgeMs) {
        await fail(item, { code: EXPIRED, message: EXPIRED_MESSAGE });
        continue;
      }
      const definition = definitions.get(item.name);
      if (!definition) {
        await fail(item, { code: "not_found", message: refusalMessage(undefined, "not_found") });
        continue;
      }
      const result = await attempt(definition, item.input as InputOf<typeof definition>, item.idempotencyKey, sendTimeoutMs);
      // Someone else is here now. Its key makes sending it again harmless.
      if (current !== owner) return false;
      if (result.status !== "refused") {
        settling = [...settling, item];
        await forgetSent(item);
        continue;
      }
      const { error } = result;
      if (isTransient(error) || error.code === "update_required") {
        stoppedBy = error.code;
        break;
      }
      if (error.code === "internal" && item.attempts + 1 < maxAttempts) {
        held.add(item.lane);
        await update({ ...item, attempts: item.attempts + 1 });
        continue;
      }
      await fail(item, { code: error.code, message: error.message, ...(error.details === undefined ? {} : { details: error.details }) });
    }

    const sent = settling;
    const turnedDown = refused;
    refused = [];
    blocked = stoppedBy;
    publish();
    if (sent.length + turnedDown.length > 0) {
      // They are sent either way, and a slow refetch must not hold up the next pass.
      let limit: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        (async () => options.onSettled?.({ sent: sent.map(view), refused: turnedDown.map(view) }))().catch(() => undefined),
        new Promise((resolve) => {
          limit = setTimeout(resolve, submitTimeoutMs);
        }),
      ]);
      clearTimeout(limit);
      settling = settling.filter((item) => !sent.includes(item));
      publish();
    }
    return current === owner && items.some(isPending);
  }

  function schedule(): void {
    clearTimeout(timer);
    misses += 1;
    timer = setTimeout(() => void run(), retryDelay(misses));
  }

  function run(): Promise<void> {
    if (running) {
      flushAgain = true;
      return running;
    }
    clearTimeout(timer);
    running = (async () => {
      try {
        do {
          flushAgain = false;
          await opened;
          const owner = current;
          if (owner === null) continue;
          if (unread || (options.lock && isOnline())) await refresh(owner);
          if (current !== owner || !isOnline() || !items.some(isPending)) continue;
          const left = await sendAll(owner);
          if (left && isOnline() && !flushAgain) schedule();
          else if (!left) misses = 0;
        } while (flushAgain);
      } catch {
        // The device's own storage failed. What waits there still does.
        schedule();
      } finally {
        running = null;
      }
    })();
    return running;
  }

  // --- the queue ---------------------------------------------------------------

  /** `submit` calls in one lane, one after the other: a slow first must not be overtaken by a quick second. */
  const lanes = new Map<string, Promise<unknown>>();

  async function submitInLane<C extends AnyOperation>(maker: string | null, definition: C, input: InputOf<C>, lane: string, key: string): Promise<SubmitResult<C>> {
    // Made before it was known who is here: it belongs to whoever that turns out to be.
    const madeBy = () => maker ?? current;
    const queues = definition.offline === "queue";
    // Someone else signed in while it waited its turn: a request would carry their token.
    const left = current !== madeBy();
    if (left && !queues) throw new OpError("unauthenticated");
    const behind = !left && queues && items.some((item) => isPending(item) && item.lane === lane);
    if (!behind && !left) {
      const result = isOnline() ? await attempt(definition, input, key, submitTimeoutMs) : ({ status: "refused", error: unreachable() } as const);
      if (result.status === "done") return { queued: false, data: result.data as CallResult<C>, journalId: result.journalId };
      if (result.status === "awaiting_confirmation") {
        return { queued: false, data: { status: result.status, journalId: result.journalId, message: result.message } as unknown as CallResult<C>, journalId: result.journalId };
      }
      if (!queues || madeBy() === null || !isTransient(result.error)) throw result.error;
    }
    const owner = madeBy()!;
    if (current === owner && items.filter(isPending).length >= maxPending) {
      throw new OpError(QUEUE_FULL, { limit: maxPending }, QUEUE_FULL_MESSAGE);
    }
    const item: Item = {
      id: newIdempotencyKey(),
      owner,
      name: definition.name,
      input,
      idempotencyKey: key,
      lane,
      createdAt: new Date(now()).toISOString(),
      attempts: 0,
    };
    try {
      await append(item);
    } catch (error) {
      // Not kept, so it must not look kept.
      throw unreachable(error);
    }
    if (behind) void run();
    else if (current === owner && isOnline() && !running) schedule();
    return { queued: true, id: item.id };
  }

  function mine(id: string): Item {
    const item = items.find((candidate) => candidate.id === id);
    if (!item) throw new OpError("not_found");
    return item;
  }

  async function sendAgain(item: Item): Promise<void> {
    await append({ ...item, failure: undefined, attempts: 0, createdAt: new Date(now()).toISOString() });
    misses = 0;
    void run();
  }

  return {
    open(owner) {
      if (owner === current) return opened;
      // A request made before it was known who is here is this person's own.
      if (current !== null) {
        for (const controller of requests) controller.abort();
        requests = new Set();
      }
      current = owner;
      unread = false;
      items = [];
      settling = [];
      refused = [];
      blocked = null;
      misses = 0;
      clearTimeout(timer);
      publish();
      if (owner !== null) {
        opened = inTurn(() => load(owner)).then(
          (loaded) => {
            if (current !== owner) return;
            items = loaded;
            publish();
          },
          () => {
            if (current === owner) unread = true;
          },
        );
        void opened.then(run);
      } else {
        opened = Promise.resolve();
      }
      return opened;
    },

    async submit(definition, input, submitOptions = {}) {
      const checked = definition.input.safeParse(input);
      if (!checked.success) throw new OpError("invalid_input", { issues: checked.error.issues });
      // Who made it, before anything is waited for.
      const owner = current;
      await opened;
      const lane = submitOptions.lane ?? "";
      const key = submitOptions.idempotencyKey ?? newIdempotencyKey();
      if (definition.offline !== "queue") return submitInLane(owner, definition, input, lane, key);
      const before = lanes.get(lane) ?? Promise.resolve();
      const result = before.then(() => submitInLane(owner, definition, input, lane, key));
      const settled = result.catch(() => undefined);
      lanes.set(lane, settled);
      void settled.then(() => {
        if (lanes.get(lane) === settled) lanes.delete(lane);
      });
      return result;
    },

    async flush() {
      misses = 0;
      await run();
    },

    state: () => snapshot,
    pending: () => snapshot.pending,
    failed: () => snapshot.failed,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async retry(id) {
      await sendAgain(mine(id));
    },

    async edit(id, input) {
      const item = mine(id);
      const checked = definitions.get(item.name)?.input.safeParse(input);
      if (checked && !checked.success) throw new OpError("invalid_input", { issues: checked.error.issues });
      await sendAgain({ ...item, input, idempotencyKey: newIdempotencyKey() });
    },

    async discard(id) {
      mine(id);
      await forget(new Set([id]));
      publish();
    },

    async clear(owner) {
      const ids = new Set((await inTurn(readIndex)).filter((entry) => entry.owner === owner).map((entry) => entry.id));
      await forget(ids);
      if (owner === current) publish();
    },
  };
}
