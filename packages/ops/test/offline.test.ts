/**
 * @jest-environment node
 */
import { createOfflineQueue, createOpsClient, OpError, type FetchLike, type OfflineQueueOptions } from "../src/client/index";
import { opQueuedMutation } from "../src/react-query/index";
import { addItem, removeItem } from "./fixtures";

type Answer = Response | Error | "never" | ((request: Sent) => Response);
interface Sent {
  name: string;
  title: string;
  key: string;
  token: string | undefined;
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const ok = () => json(200, { data: { id: "i", title: "t" }, journalId: "j" });
const refuse = (status: number, code: string, details?: unknown) => json(status, { error: { code, message: `${code}.`, details } });
const offlineError = new TypeError("Network request failed");

function storage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (key: string) => data.get(key) ?? null,
    setItem: async (key: string, value: string) => void data.set(key, value),
    removeItem: async (key: string) => void data.delete(key),
  };
}

/** The device: what `answer` says for each request, and what was sent. */
function device(over: Partial<OfflineQueueOptions> & { store?: ReturnType<typeof storage> } = {}) {
  const world = {
    online: true,
    token: "ann-token" as string | Promise<string>,
    sent: [] as Sent[],
    answer: (() => ok()) as (request: Sent) => Answer,
    store: over.store ?? storage(),
  };
  const fetch: FetchLike = (url, init) => {
    const headers = Object.fromEntries(Object.entries(init.headers as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    const request: Sent = {
      name: url.split("/").pop()!,
      title: JSON.parse(String(init.body)).title,
      key: headers["idempotency-key"]!,
      token: headers.authorization,
    };
    expect(request.key).toBeTruthy();
    world.sent.push(request);
    const answer = world.answer(request);
    if (answer instanceof Error) return Promise.reject(answer);
    if (answer === "never") {
      return new Promise((_, reject) => {
        init.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
      });
    }
    return Promise.resolve(typeof answer === "function" ? answer(request) : answer);
  };
  const client = createOpsClient({ baseUrl: "https://a.test", fetch, retries: 0, getToken: () => world.token });
  const start = () =>
    createOfflineQueue({ client, storage: world.store, operations: [addItem], isOnline: () => world.online, ...over });
  return { world, queue: start(), start };
}

const titles = (writes: readonly { input: unknown }[]) => writes.map((write) => (write.input as { title: string }).title);
const add = (queue: ReturnType<typeof createOfflineQueue>, title: string, lane?: string) => queue.submit(addItem, { title }, { lane });

beforeEach(() => jest.useFakeTimers({ now: new Date("2026-12-31T20:00:00Z") }));
afterEach(() => jest.useRealTimers());
/** Lets timers up to `ms` and every promise between them run. */
const pass = (ms = 0) => jest.advanceTimersByTimeAsync(ms);

describe("submit", () => {
  test("online, it calls and returns the result", async () => {
    const { queue, world } = device();
    await queue.open("ann");
    expect(await add(queue, "a")).toEqual({ queued: false, data: { id: "i", title: "t" }, journalId: "j" });
    expect(world.sent).toHaveLength(1);
    expect(queue.pending()).toEqual([]);
  });

  test("offline, an opted-in write waits without a request; any other is refused at once", async () => {
    const { queue, world } = device();
    await queue.open("ann");
    world.online = false;
    expect(await add(queue, "a")).toEqual({ queued: true, id: expect.any(String) });
    await expect(queue.submit(removeItem, { id: "1" })).rejects.toMatchObject({ code: "unreachable" });
    expect(world.sent).toEqual([]);
    expect(titles(queue.pending())).toEqual(["a"]);
  });

  test("with nobody signed in nothing is kept", async () => {
    const { queue, world } = device();
    world.online = false;
    await expect(add(queue, "a")).rejects.toMatchObject({ code: "unreachable" });
    expect(world.store.data.size).toBe(0);
  });

  test("a write that got no answer waits under the key it was sent with", async () => {
    const { queue, world } = device();
    await queue.open("ann");
    world.answer = () => offlineError;
    await add(queue, "a");
    world.answer = ok;
    await queue.flush();
    expect(world.sent).toHaveLength(2);
    expect(world.sent[1]!.key).toBe(world.sent[0]!.key);
    expect(queue.pending()).toEqual([]);
  });

  test("an answer that never comes counts as offline, also when the token is what hangs", async () => {
    const { queue, world } = device();
    await queue.open("ann");
    world.answer = () => "never";
    const first = add(queue, "a");
    await pass(10_000);
    expect(await first).toMatchObject({ queued: true });
    world.token = new Promise<string>(() => undefined);
    const other = add(queue, "b", "other");
    await pass(10_000);
    expect(await other).toMatchObject({ queued: true });
  });

  test.each([
    ["busy", () => refuse(503, "busy")],
    ["rate_limited", () => refuse(429, "rate_limited")],
    ["a session that needs a refresh", () => refuse(401, "unauthenticated")],
    ["a proxy with no server behind it", () => new Response("<html>", { status: 504 })],
    ["a Wi-Fi sign-in page", () => new Response("<html>Welcome", { status: 200 })],
  ])("%s: the write waits", async (_name, answer) => {
    const { queue, world } = device();
    await queue.open("ann");
    world.answer = answer;
    expect(await add(queue, "a")).toMatchObject({ queued: true });
  });

  test("a refusal reaches the caller and nothing is kept", async () => {
    const { queue, world } = device();
    await queue.open("ann");
    world.answer = () => refuse(409, "conflict");
    await expect(add(queue, "a")).rejects.toMatchObject({ code: "conflict" });
    await expect(add(queue, "")).rejects.toMatchObject({ code: "invalid_input" });
    expect(queue.state()).toMatchObject({ pending: [], failed: [] });
  });

  test("a quick second write never overtakes a slow first, nor one that waits", async () => {
    const { queue, world } = device();
    await queue.open("ann");
    world.answer = ({ title }) => (title === "a" ? "never" : ok());
    const both = Promise.all([add(queue, "a"), add(queue, "b")]);
    await pass(10_000);
    expect(await both).toEqual([expect.objectContaining({ queued: true }), expect.objectContaining({ queued: true })]);
    // The second one started a send, which waits its own time for the first.
    await pass(30_000);
    world.answer = ok;
    world.sent = [];
    await queue.flush();
    expect(world.sent.map((s) => s.title)).toEqual(["a", "b"]);
  });

  test("a full queue refuses instead of losing a write", async () => {
    const { queue, world } = device({ maxPending: 1 });
    await queue.open("ann");
    world.online = false;
    await add(queue, "a");
    await expect(add(queue, "b")).rejects.toMatchObject({ code: "queue_full" });
    expect(titles(queue.pending())).toEqual(["a"]);
  });

  test("a write the device cannot save is refused, not shown as waiting", async () => {
    const { queue, world } = device();
    await queue.open("ann");
    world.online = false;
    world.store.setItem = async () => {
      throw new Error("disk full");
    };
    await expect(add(queue, "a")).rejects.toMatchObject({ code: "unreachable" });
    expect(queue.pending()).toEqual([]);
  });
});

/** A device back online, with these writes still waiting. */
async function waiting(names: [string, string?][], over?: Parameters<typeof device>[0]) {
  const made = device(over);
  await made.queue.open("ann");
  made.world.online = false;
  for (const [title, lane] of names) await add(made.queue, title, lane);
  made.world.online = true;
  return made;
}

describe("sending", () => {
  test("order is kept across a failure, and the timer tries again by itself", async () => {
    const { queue, world } = await waiting([["a"], ["b"], ["c"]]);
    world.answer = ({ title }) => (title === "b" ? offlineError : ok());
    await queue.flush();
    expect(world.sent.map((s) => s.title)).toEqual(["a", "b"]);
    expect(queue.state()).toMatchObject({ blocked: "unreachable" });
    expect(titles(queue.pending())).toEqual(["b", "c"]);
    world.answer = ok;
    await pass(2_000);
    expect(world.sent.map((s) => s.title)).toEqual(["a", "b", "b", "c"]);
    expect(queue.state()).toMatchObject({ pending: [], blocked: null });
  });

  test("the wait doubles up to a minute, and a flush starts it over", async () => {
    const { queue, world } = await waiting([["a"]]);
    world.answer = () => offlineError;
    await queue.flush();
    await pass(2_000 + 4_000 + 8_000);
    expect(world.sent).toHaveLength(4);
    await queue.flush();
    await pass(2_000);
    expect(world.sent).toHaveLength(6);
  });

  test("a refused write moves to the failed list with its details and the rest go on", async () => {
    const { queue, world } = await waiting([["a"], ["b"], ["c"]]);
    world.answer = ({ title }) => (title === "a" ? refuse(422, "ticket_used", { at: "19:02" }) : ok());
    await queue.flush();
    expect(world.sent.map((s) => s.title)).toEqual(["a", "b", "c"]);
    expect(queue.pending()).toEqual([]);
    expect(queue.failed()).toEqual([
      expect.objectContaining({ input: { title: "a" }, error: { code: "ticket_used", message: "ticket_used.", details: { at: "19:02" } } }),
    ]);
  });

  test("one write the server crashes on holds up its own lane only, then fails", async () => {
    const { queue, world } = await waiting([["bad", "x"], ["after", "x"], ["free", "y"]]);
    world.answer = ({ title }) => (title === "bad" ? refuse(500, "internal") : ok());
    await queue.flush();
    expect(world.sent.map((s) => s.title)).toEqual(["bad", "free"]);
    for (let i = 0; i < 3; i++) await queue.flush();
    expect(titles(queue.pending())).toEqual(["bad", "after"]);
    await queue.flush();
    expect(queue.pending()).toEqual([]);
    expect(queue.failed()).toMatchObject([{ input: { title: "bad" }, error: { code: "internal" } }]);
  });

  test("a session that ran out pauses everything and loses nothing", async () => {
    const { queue, world } = await waiting([["a"], ["b", "y"]]);
    world.answer = () => refuse(401, "unauthenticated");
    await queue.flush();
    expect(world.sent).toHaveLength(1);
    expect(queue.state()).toMatchObject({ blocked: "unauthenticated", failed: [] });
    expect(titles(queue.pending())).toEqual(["a", "b"]);
  });

  test("a write older than the server's memory is not sent", async () => {
    const { queue, world } = await waiting([["old"]]);
    jest.setSystemTime(new Date("2027-01-30T20:00:00Z"));
    await queue.flush();
    expect(world.sent).toEqual([]);
    expect(queue.failed()).toMatchObject([{ error: { code: "expired" } }]);
  });

  test("sent writes stay in pending until the refetch is done", async () => {
    let refetched!: () => void;
    const onSettled = jest.fn(() => new Promise<void>((resolve) => (refetched = resolve)));
    const { queue } = await waiting([["a"], ["b"]], { onSettled });
    const done = queue.flush();
    await pass();
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(titles(queue.pending())).toEqual(["a", "b"]);
    refetched();
    await done;
    expect(queue.pending()).toEqual([]);
  });

  test("a restart keeps what waits, what failed, and their order", async () => {
    const { queue, world, start } = await waiting([["a"], ["b"], ["c"]]);
    world.answer = ({ title }) => (title === "a" ? refuse(409, "conflict") : offlineError);
    await queue.flush();
    world.online = false;
    const again = start();
    await again.open("ann");
    expect(titles(again.failed())).toEqual(["a"]);
    expect(titles(again.pending())).toEqual(["b", "c"]);
    world.online = true;
    world.answer = ok;
    world.sent = [];
    await again.flush();
    expect(world.sent.map((s) => s.title)).toEqual(["b", "c"]);
    expect([...world.store.data.keys()].filter((key) => key.includes("item:"))).toHaveLength(1);
  });

  test("an item that cannot be read does not take the others with it", async () => {
    const { world, queue, start } = await waiting([["a"], ["b"]]);
    world.online = false;
    world.store.data.set(`ops-offline:v1:item:${queue.pending()[0]!.id}`, "{broken");
    const again = start();
    await again.open("ann");
    expect(titles(again.pending())).toEqual(["b"]);
  });
});

test("a write edited or discarded while it is on its way is not settled by the answer to the old one", async () => {
  const { queue, world } = await waiting([["a"]]);
  const [a] = queue.pending();
  let discarded: Promise<void> | undefined;
  world.answer = () => {
    discarded = queue.discard(a!.id);
    return refuse(422, "item_gone");
  };
  await queue.flush();
  await discarded;
  expect(queue.failed()).toEqual([]);
  expect([...world.store.data.keys()].filter((key) => key.includes("item:"))).toEqual([]);
});

test("refused writes are reported too, so what is on screen can be read again", async () => {
  const onSettled = jest.fn();
  const { queue, world } = await waiting([["a"], ["b"]], { onSettled });
  world.answer = (request) => (request.title === "a" ? refuse(422, "item_gone") : ok());
  await queue.flush();
  expect(onSettled).toHaveBeenCalledTimes(1);
  const [{ sent, refused }] = onSettled.mock.calls[0]!;
  expect([titles(sent), titles(refused)]).toEqual([["b"], ["a"]]);
});

describe("whose write it is", () => {
  test("another person neither sees nor sends it; its owner does, on coming back", async () => {
    const { queue, world } = device();
    await queue.open("ann");
    world.online = false;
    await add(queue, "ann's");
    await queue.open(null);
    expect(queue.state()).toMatchObject({ owner: null, pending: [] });
    world.online = true;
    world.token = "bob-token";
    await queue.open("bob");
    await queue.flush();
    expect(queue.pending()).toEqual([]);
    expect(world.sent).toEqual([]);
    world.token = "ann-token";
    await queue.open("ann");
    await pass();
    expect(world.sent).toMatchObject([{ title: "ann's", token: "Bearer ann-token" }]);
  });

  test("a write waiting for its token never leaves with the next person's", async () => {
    const { queue, world } = device();
    await queue.open("ann");
    world.online = false;
    await add(queue, "ann's");
    world.online = true;
    let give!: (token: string) => void;
    world.token = new Promise<string>((resolve) => (give = resolve));
    void queue.flush();
    await pass();
    await queue.open("bob");
    give("bob-token");
    await pass();
    expect(world.sent).toEqual([]);
    expect(queue.pending()).toEqual([]);
    world.token = "ann-token";
    await queue.open("ann");
    await pass();
    expect(world.sent).toMatchObject([{ title: "ann's", token: "Bearer ann-token" }]);
  });

  test("a write waiting its turn behind a slow one stays its maker's when someone else signs in", async () => {
    const { queue, world } = device();
    await queue.open("ann");
    world.answer = () => "never";
    const slow = add(queue, "a");
    const behind = add(queue, "b");
    await pass();
    world.token = "bob-token";
    world.answer = ok;
    await queue.open("bob");
    expect(await slow).toMatchObject({ queued: true });
    expect(await behind).toMatchObject({ queued: true });
    expect(world.sent.map((request) => request.token)).toEqual(["Bearer ann-token"]);
    expect(queue.pending()).toEqual([]);

    world.token = "ann-token";
    await queue.open("ann");
    await pass();
    expect(world.sent.slice(1).map((request) => [request.title, request.token])).toEqual([["a", "Bearer ann-token"], ["b", "Bearer ann-token"]]);
  });

  test("a write made while the device is still being read belongs to who made it", async () => {
    const { queue, world } = device();
    world.online = false;
    void queue.open("ann");
    const made = add(queue, "a");
    await queue.open("bob");
    expect(await made).toMatchObject({ queued: true });
    expect(queue.pending()).toEqual([]);
    await queue.open("ann");
    expect(titles(queue.pending())).toEqual(["a"]);
  });

  test("a write made before it was known who is here goes on, and is kept for whoever that is", async () => {
    const { queue, world } = device();
    world.answer = () => "never";
    const saved = add(queue, "a");
    const behind = add(queue, "b");
    await pass();
    await queue.open("ann");
    await pass(5_000);
    // Still on its way: opening did not stop it.
    expect(titles(queue.pending())).toEqual([]);
    await pass(5_000);
    expect(await saved).toMatchObject({ queued: true });
    world.answer = ok;
    expect(await behind).toMatchObject({ queued: true });
    expect(titles(queue.pending())).toEqual(["a", "b"]);
  });

  test("a storage that cannot be read at first hides nothing for long", async () => {
    const { queue, world, start } = device();
    await queue.open("ann");
    world.online = false;
    await add(queue, "a");
    const next = start();
    const read = jest.spyOn(world.store, "getItem").mockRejectedValue(new Error("locked"));
    await next.open("ann");
    await pass();
    expect(next.pending()).toEqual([]);
    read.mockRestore();
    await pass(4_000);
    expect(titles(next.pending())).toEqual(["a"]);
  });

  test("clear removes one person's writes from the device", async () => {
    const { queue, world } = device();
    world.online = false;
    await queue.open("ann");
    await add(queue, "a");
    await queue.open("bob");
    await add(queue, "b");
    await queue.clear("ann");
    expect(titles(queue.pending())).toEqual(["b"]);
    expect([...world.store.data.values()].join()).not.toContain("ann");
  });
});

describe("two tabs of one browser", () => {
  /** Two queues over one storage; the first has "a" and "b" waiting and the second has read them. */
  async function tabs() {
    const { queue, world, start } = device({ lock: (task) => task() });
    await queue.open("ann");
    world.online = false;
    await add(queue, "a");
    await add(queue, "b");
    const other = start();
    await other.open("ann");
    await pass();
    return { queue, other, world };
  }

  test("what one discarded, the other does not send", async () => {
    const { queue, other, world } = await tabs();
    await queue.discard(queue.pending()[0]!.id);
    world.online = true;
    await other.flush();
    expect(world.sent.map((request) => request.title)).toEqual(["b"]);
  });

  test("what one discards while the other sends the one before it stays discarded", async () => {
    const { queue, other, world } = await tabs();
    const [, b] = queue.pending();
    world.answer = () => "never";
    world.online = true;
    const flushed = other.flush();
    await pass();
    await queue.discard(b!.id);
    world.answer = ok;
    await pass(30_000);
    await flushed;
    await pass(60_000);
    expect(new Set(world.sent.map((request) => request.title))).toEqual(new Set(["a"]));
  });

  test("a refusal in one does not bring back what the other discarded", async () => {
    const { queue, other, world } = await tabs();
    const [a] = queue.pending();
    let discarded: Promise<void> | undefined;
    world.online = true;
    world.answer = (request) => {
      if (request.title === "a") discarded = queue.discard(a!.id);
      return refuse(422, "item_gone");
    };
    await other.flush();
    await discarded;
    await other.open(null);
    await other.open("ann");
    expect(titles(other.failed())).toEqual(["b"]);
  });

  test("what one discards while the other sends the one before it is not sent in the same go", async () => {
    const { queue, other, world } = await tabs();
    const [, b] = queue.pending();
    let discarded: Promise<void> | undefined;
    world.online = true;
    world.answer = () => {
      discarded ??= queue.discard(b!.id);
      return ok();
    };
    await other.flush();
    await discarded;
    expect(world.sent.map((request) => request.title)).toEqual(["a"]);
  });

  test.each([
    ["took", () => ok()],
    ["refused", () => refuse(422, "item_gone")],
  ])("a late answer that %s the old text leaves the corrected one alone", async (_name, answer) => {
    const { queue, other, world } = await tabs();
    const [a, b] = queue.pending();
    await queue.discard(b!.id);
    let edited: Promise<void> | undefined;
    world.online = true;
    world.answer = (request) => {
      if (request.title !== "a") return "never";
      edited = queue.edit(a!.id, { title: "corrected" });
      return answer();
    };
    const flushed = other.flush();
    await pass(0);
    await edited;
    await pass(30_000);
    await flushed;
    await other.open(null);
    await other.open("ann");
    expect(titles(other.pending())).toEqual(["corrected"]);
    expect(other.failed()).toEqual([]);
  });

  test("one sends what the other added after it was opened", async () => {
    const { queue, other, world } = await tabs();
    await add(queue, "c");
    world.online = true;
    await other.flush();
    expect(world.sent.map((request) => request.title)).toEqual(["a", "b", "c"]);
  });
});

describe("what the person does with a refused write", () => {
  async function refused() {
    const made = device();
    await made.queue.open("ann");
    made.world.online = false;
    await add(made.queue, "a");
    made.world.online = true;
    made.world.answer = () => refuse(409, "conflict");
    await made.queue.flush();
    made.world.answer = ok;
    return { ...made, id: made.queue.failed()[0]!.id };
  }

  test("retry sends it again under its key", async () => {
    const { queue, world, id } = await refused();
    await queue.retry(id);
    await pass();
    expect(world.sent[1]).toEqual(world.sent[0]);
    expect(queue.state()).toMatchObject({ pending: [], failed: [] });
  });

  test("edit sends the new input under a new key", async () => {
    const { queue, world, id } = await refused();
    await expect(queue.edit(id, { title: "" })).rejects.toMatchObject({ code: "invalid_input" });
    await queue.edit(id, { title: "b" });
    await pass();
    expect(world.sent[1]!.title).toBe("b");
    expect(world.sent[1]!.key).not.toBe(world.sent[0]!.key);
  });

  test("discard removes it from the device", async () => {
    const { queue, world, id } = await refused();
    await queue.discard(id);
    expect(queue.failed()).toEqual([]);
    expect([...world.store.data.keys()].filter((key) => key.includes("item:"))).toEqual([]);
    await expect(queue.retry(id)).rejects.toBeInstanceOf(OpError);
  });
});

test("opQueuedMutation goes through the queue, offline too, with one key per variables object", async () => {
  const { queue, world } = device();
  await queue.open("ann");
  world.answer = () => offlineError;
  const mutation = opQueuedMutation(queue, addItem, { lane: ({ title }) => title });
  expect(mutation.networkMode).toBe("always");
  expect(await mutation.mutationFn({ title: "a" })).toMatchObject({ queued: true });
  expect(queue.pending()).toMatchObject([{ lane: "a", idempotencyKey: world.sent[0]!.key }]);
});

test("the client gives up on a try after timeoutMs, and stops at once when the caller aborts", async () => {
  const hang: FetchLike = () => new Promise(() => undefined);
  const client = createOpsClient({ baseUrl: "https://a.test", fetch: hang, retries: 1, retryDelayMs: () => 0, timeoutMs: 5_000 });
  const late = client.call(addItem, { title: "a" }).catch((error: OpError) => error.code);
  await pass(10_001);
  expect(await late).toBe("unreachable");
  const controller = new AbortController();
  const left = client.call(addItem, { title: "a" }, { signal: controller.signal }).catch((error: Error) => error.name);
  await pass();
  controller.abort();
  expect(await left).toBe("AbortError");
});
