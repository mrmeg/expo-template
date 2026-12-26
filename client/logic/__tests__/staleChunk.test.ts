import { readFileSync } from "node:fs";
import path from "node:path";
import {
  STALE_CHUNK_RELOAD_KEY,
  STALE_CHUNK_RELOAD_WINDOW_MS,
  claimStaleChunkReload,
  isStaleChunkError,
  recordStaleChunkReload,
  type StaleChunkEnvironment,
} from "../staleChunk";

const chunkUrl = (name: string) => `https://app.example/_expo/static/js/web/${name}.js`;

/** Shaped like the error Expo's `fetchThenEval.web.ts` rejects with. */
const requestError = (name = "tasks-a5e5fe47") =>
  Object.assign(new Error(`Loading module ${chunkUrl(name)} failed.\n(error: ${chunkUrl(name)})`), {
    name: "AsyncRequireError",
  });
const unknownModuleError = () => new Error("Requiring unknown module \"12\".");
const unregisteredError = () =>
  new Error(`Chunk ${chunkUrl("tasks-a5e5fe47")} did not finish registering its modules. Check the console.`);

/** A tab: its storage outlives each reload, its clock moves by hand. */
function tab() {
  const store = new Map<string, string>();
  const state = { online: true, now: 1_800_000_000_000 };
  const env: StaleChunkEnvironment = {
    storage: () => ({
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => void store.set(key, value),
    }),
    isOnline: () => state.online,
    now: () => state.now,
  };
  return { env, state, store };
}

describe("isStaleChunkError", () => {
  it.each([
    ["a chunk request that failed", requestError()],
    ["a module id the loaded build does not have", unknownModuleError()],
    ["a script that loaded but was not the chunk", unregisteredError()],
  ])("matches %s", (_label, error) => {
    expect(isStaleChunkError(error)).toBe(true);
  });

  it.each([
    ["an ordinary render error", new TypeError("Cannot read properties of undefined (reading 'map')")],
    ["a failed API request", new TypeError("Failed to fetch")],
    ["an app's own words about modules", new Error("Loading module failed")],
    ["an app's own words about chunks", new Error("Upload chunk 3 did not finish")],
    [
      "a third-party script's webpack chunk",
      Object.assign(new Error("Loading chunk 12 failed."), { name: "ChunkLoadError" }),
    ],
    ["a thrown string", "Requiring unknown module \"12\"."],
    ["nothing", undefined],
    ["null", null],
  ])("does not match %s", (_label, error) => {
    expect(isStaleChunkError(error)).toBe(false);
  });

  it("matches what the installed Expo and Metro runtimes throw", () => {
    const expo = path.dirname(require.resolve("expo/package.json"));
    const loader = (file: string) => readFileSync(path.join(expo, "src/async-require", file), "utf8");
    // Resolved from Expo, whose Metro is the one that bundles the app.
    const metroRequire = readFileSync(
      require.resolve("metro-runtime/src/polyfills/require.js", { paths: [expo] }),
      "utf8"
    );

    expect(loader("fetchThenEval.web.ts")).toContain("name = 'AsyncRequireError'");
    expect(loader("buildAsyncRequire.ts")).toContain("Chunk ${cacheKey} did not finish registering its modules.");
    expect(metroRequire).toContain("Requiring unknown module \"' + id");
  });
});

describe("claimStaleChunkReload", () => {
  it("allows one reload for a stale chunk, and records it", () => {
    const { env, store } = tab();

    expect(claimStaleChunkReload(requestError(), env)).toBe(true);
    expect(store.has(STALE_CHUNK_RELOAD_KEY)).toBe(true);
  });

  it("never reloads for an ordinary error", () => {
    const { env, store } = tab();

    expect(claimStaleChunkReload(new TypeError("boom"), env)).toBe(false);
    expect(store.size).toBe(0);
  });

  it("does not reload offline, and keeps the reload for when the connection is back", () => {
    const { env, state, store } = tab();
    state.online = false;

    expect(claimStaleChunkReload(requestError(), env)).toBe(false);
    expect(store.size).toBe(0);

    state.online = true;
    expect(claimStaleChunkReload(requestError(), env)).toBe(true);
  });

  it("does not reload twice for the same failure, however long each load takes to fail", () => {
    const { env, state } = tab();
    claimStaleChunkReload(requestError(), env);

    state.now += 10 * STALE_CHUNK_RELOAD_WINDOW_MS;
    expect(claimStaleChunkReload(requestError(), env)).toBe(false);
  });

  it("does not reload for another chunk within a minute, and does after it", () => {
    const { env, state } = tab();
    claimStaleChunkReload(requestError("tasks-1"), env);

    state.now += STALE_CHUNK_RELOAD_WINDOW_MS - 1;
    expect(claimStaleChunkReload(requestError("media-1"), env)).toBe(false);

    state.now += 1;
    expect(claimStaleChunkReload(requestError("media-1"), env)).toBe(true);
  });

  const refuse = (): never => {
    throw new Error("The operation is insecure.");
  };

  it.each<[string, StaleChunkEnvironment["storage"]]>([
    ["reading storage throws", refuse],
    ["there is no storage", () => null as never],
    ["a write throws", () => ({ getItem: () => null, setItem: refuse })],
    ["a write does not stick", () => ({ getItem: () => null, setItem: () => {} })],
  ])("does not reload when %s, since nothing could stop a loop", (_label, storage) => {
    expect(claimStaleChunkReload(requestError(), { ...tab().env, storage })).toBe(false);
  });

  it("counts a reload the user asked for", () => {
    const { env } = tab();
    recordStaleChunkReload(requestError(), env);

    expect(claimStaleChunkReload(requestError(), env)).toBe(false);
  });
});
