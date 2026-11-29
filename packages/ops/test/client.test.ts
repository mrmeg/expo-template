/**
 * @jest-environment node
 */
import { OpError, isAwaitingConfirmation } from "../src/index";
import { createOpsClient, newIdempotencyKey, type FetchLike } from "../src/client/index";
import { invalidationKeys, opMutation, opQuery } from "../src/react-query/index";
import { addItem, findItem, listItems, removeItem, renameItem } from "./fixtures";

type Seen = { url: string; method: string; headers: Record<string, string>; body: unknown };

/** A scripted server: each entry answers one request, a thrown value is a network failure. */
function scripted(...answers: (Response | Error)[]) {
  const seen: Seen[] = [];
  const fetch: FetchLike = async (url, init) => {
    seen.push({
      url,
      method: init.method ?? "GET",
      headers: Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v])),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    const answer = answers.shift();
    if (!answer) throw new Error("no more scripted answers");
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { seen, fetch };
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

const options = (fetch: FetchLike) => ({ baseUrl: "https://api.example.com/", fetch, getToken: () => "tok", retryDelayMs: () => 0 });

describe("client", () => {
  test("invalid input is refused before any request is sent", async () => {
    const server = scripted();
    const client = createOpsClient(options(server.fetch));
    const error = await client.call(addItem, { title: "" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(OpError);
    expect((error as OpError).code).toBe("invalid_input");
    expect(server.seen).toEqual([]);
    const safe = await client.safeCall(findItem, { id: 5 as unknown as string });
    expect(safe.status).toBe("refused");
    expect(server.seen).toEqual([]);
  });

  test("one idempotency key per write, reused on every retry", async () => {
    const item = { id: "i1", title: "Milk" };
    const server = scripted(new TypeError("Network request failed"), json(503, { error: { code: "busy", message: "busy" } }), json(200, { data: item, journalId: "j1" }));
    const client = createOpsClient(options(server.fetch));
    expect(await client.call(addItem, { title: "Milk" })).toEqual(item);
    expect(server.seen).toHaveLength(3);
    const keys = server.seen.map((s) => s.headers["idempotency-key"]);
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toBeTruthy();
    // A second write gets a new key.
    const next = scripted(json(200, { data: item, journalId: "j2" }));
    await createOpsClient(options(next.fetch)).call(addItem, { title: "Milk" });
    expect(next.seen[0]!.headers["idempotency-key"]).not.toBe(keys[0]);
  });

  test("POST with a JSON body for writes, GET with the input in the query for reads", async () => {
    const server = scripted(json(200, { data: { id: "i1", title: "Milk" }, journalId: "j" }), json(200, { data: { id: "i1", title: "Milk" }, journalId: null }));
    const client = createOpsClient({ ...options(server.fetch), appVersion: "2.0.0", platform: "android" });
    await client.call(addItem, { title: "Milk" });
    await client.call(findItem, { id: "i 1" });
    expect(server.seen[0]).toMatchObject({ url: "https://api.example.com/api/ops/items.add", method: "POST", body: { title: "Milk" } });
    expect(server.seen[0]!.headers).toMatchObject({ authorization: "Bearer tok", "x-app-version": "2.0.0", "x-app-platform": "android" });
    expect(server.seen[1]).toMatchObject({ url: `https://api.example.com/api/ops/items.find?input=${encodeURIComponent('{"id":"i 1"}')}`, method: "GET" });
    expect(server.seen[1]!.headers["idempotency-key"]).toBeUndefined();
  });

  test("a cacheable public read is sent without the token", async () => {
    const server = scripted(json(200, { data: { items: [] }, journalId: null }));
    await createOpsClient(options(server.fetch)).call(listItems, { limit: 2 });
    expect(server.seen[0]!.headers.authorization).toBeUndefined();
  });

  test("refusals: typed in safeCall, thrown by call", async () => {
    const body = { error: { code: "item_not_found", message: "That item is gone. Refresh the list." } };
    const server = scripted(json(422, body), json(422, body));
    const client = createOpsClient(options(server.fetch));
    const safe = await client.safeCall(findItem, { id: "x" });
    expect(safe).toEqual({ status: "refused", error: expect.any(OpError) });
    if (safe.status === "refused") expect([safe.error.code, safe.error.message]).toEqual(["item_not_found", "That item is gone. Refresh the list."]);
    expect(await client.call(findItem, { id: "x" }).catch((e: OpError) => e.code)).toBe("item_not_found");
  });

  test("no answer after the retries is the client refusal unreachable", async () => {
    const server = scripted(new TypeError("offline"), new TypeError("offline"), new TypeError("offline"));
    const safe = await createOpsClient(options(server.fetch)).safeCall(findItem, { id: "x" });
    expect(safe.status === "refused" && safe.error.code).toBe("unreachable");
    expect(server.seen).toHaveLength(3);
  });

  test("202 resolves to awaiting confirmation, not an error", async () => {
    const server = scripted(json(202, { status: "awaiting_confirmation", journalId: "j9", message: "Waiting for you to approve this in the app." }));
    const result = await createOpsClient(options(server.fetch)).call(removeItem, { id: "x" });
    expect(isAwaitingConfirmation(result)).toBe(true);
    if (isAwaitingConfirmation(result)) expect(result.journalId).toBe("j9");
  });

  test("output is validated only when validateOutput is on", async () => {
    const wrong = { data: { id: 1 }, journalId: null };
    const loose = scripted(json(200, wrong));
    expect(await createOpsClient(options(loose.fetch)).call(findItem, { id: "x" })).toEqual({ id: 1 } as never);
    const strict = scripted(json(200, wrong));
    const safe = await createOpsClient({ ...options(strict.fetch), validateOutput: true }).safeCall(findItem, { id: "x" });
    expect(safe.status === "refused" && [safe.error.code, (safe.error.details as { reason: string }).reason]).toEqual(["internal", "output_mismatch"]);
  });

  test("newIdempotencyKey works without crypto.randomUUID (Hermes)", () => {
    const original = globalThis.crypto;
    try {
      Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
      const a = newIdempotencyKey();
      const b = newIdempotencyKey();
      expect(a).not.toBe(b);
      expect(a).toMatch(/^[\x21-\x7e]{1,200}$/);
    } finally {
      Object.defineProperty(globalThis, "crypto", { value: original, configurable: true });
    }
  });
});

describe("react-query options", () => {
  test("opQuery is a plain { queryKey, queryFn }", async () => {
    const server = scripted(json(200, { data: { items: [] }, journalId: null }));
    const options_ = opQuery(createOpsClient(options(server.fetch)), listItems, { limit: 3 });
    expect(Object.keys(options_)).toEqual(["queryKey", "queryFn"]);
    expect(options_.queryKey).toEqual(["items.list", { limit: 3 }]);
    expect(await options_.queryFn({})).toEqual({ items: [] });
  });

  test("invalidationKeys is one [name] key per read the write makes stale", () => {
    expect(invalidationKeys(addItem)).toEqual([["items.list"], ["items.find"]]);
    expect(invalidationKeys(renameItem)).toEqual([]);
    // An opQuery key starts with the same name, so the key matches every input of that read.
    expect(opQuery(createOpsClient(options(scripted().fetch)), listItems, { limit: 3 }).queryKey[0]).toBe("items.list");
  });

  test("opMutation carries the keys under meta.invalidates", () => {
    const client = createOpsClient(options(scripted().fetch));
    expect(opMutation(client, addItem).meta).toEqual({ invalidates: [["items.list"], ["items.find"]] });
    expect(opMutation(client, renameItem).meta).toEqual({ invalidates: [] });
  });

  test("opMutation reuses the key when TanStack retries with the same variables", async () => {
    const item = { id: "i1", title: "Milk" };
    const server = scripted(json(200, { data: item, journalId: "a" }), json(200, { data: item, journalId: "a" }), json(200, { data: item, journalId: "b" }));
    const mutation = opMutation(createOpsClient(options(server.fetch)), addItem);
    expect(mutation.mutationKey).toEqual(["items.add"]);
    const variables = { title: "Milk" };
    await mutation.mutationFn(variables);
    await mutation.mutationFn(variables); // a retry: same object
    await mutation.mutationFn({ title: "Milk" }); // a new submission
    const keys = server.seen.map((s) => s.headers["idempotency-key"]);
    expect(keys[0]).toBe(keys[1]!);
    expect(keys[2]).not.toBe(keys[0]!);
  });
});
