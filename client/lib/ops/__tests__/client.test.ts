/**
 * The app's operations client: what every `/api/ops` request carries, and the
 * update-required notice. The server side is the database suites'.
 */
import { appConfig } from "@mrmeg/ops";
import type { FetchLike } from "@mrmeg/ops/client";

import { tasksBoard } from "@/core/tasks/operations";
import { setAuthTokenGetter } from "@/client/lib/api/authToken";
import { createAppOpsClient } from "@/client/lib/ops/client";
import {
  isUpdateRequired,
  resetUpdateRequired,
  subscribeUpdateRequired,
} from "@/client/lib/ops/updateRequired";

jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { version: "1.2.3" } } }));

const BOARD = { open: { count: 0, tasks: [] }, done: { count: 0, tasks: [] } };

function answer(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

function recordingFetch(respond: (url: string, init: RequestInit) => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, init });
    return respond(url, init);
  };
  return { fetch, calls };
}

const header = (init: RequestInit, name: string) => (init.headers as Record<string, string>)[name];

afterEach(() => {
  setAuthTokenGetter(null);
  resetUpdateRequired();
});

it("sends a read to /api/ops/<name> with its input, the app version and platform, and the bearer token", async () => {
  setAuthTokenGetter(async () => "token-1");
  const { fetch, calls } = recordingFetch(() => answer(200, { data: BOARD, journalId: null }));
  const client = createAppOpsClient({ fetch, retries: 0 });

  expect(await client.call(tasksBoard, {})).toEqual(BOARD);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.url).toBe("/api/ops/tasks.board?input=%7B%7D");
  expect(calls[0]!.init.method).toBe("GET");
  expect(header(calls[0]!.init, "authorization")).toBe("Bearer token-1");
  expect(header(calls[0]!.init, "X-App-Platform")).toBe("ios");
  expect(header(calls[0]!.init, "X-App-Version")).toBe("1.2.3");
});

it("sends no token when auth registered none", async () => {
  const { fetch, calls } = recordingFetch(() => answer(401, { error: { code: "unauthenticated", message: "Sign in, then try again." } }));
  const client = createAppOpsClient({ fetch, retries: 0 });

  const result = await client.safeCall(tasksBoard, {});
  expect(result).toMatchObject({ status: "refused", error: { code: "unauthenticated" } });
  expect(header(calls[0]!.init, "authorization")).toBeUndefined();
});

it("checks answers against the definition in development", async () => {
  const { fetch } = recordingFetch(() => answer(200, { data: { open: "nope" }, journalId: null }));
  const result = await createAppOpsClient({ fetch, retries: 0 }).safeCall(tasksBoard, {});
  expect(result).toMatchObject({ status: "refused", error: { code: "internal" } });
});

it("raises the update-required notice once, on the first update_required refusal", async () => {
  const listener = jest.fn();
  subscribeUpdateRequired(listener);
  const refusal = { error: { code: "update_required", message: "Update.", details: { minimumVersion: "9.0.0", updateUrl: null } } };
  const { fetch } = recordingFetch(() => answer(426, refusal));
  const client = createAppOpsClient({ fetch, retries: 0 });

  expect(isUpdateRequired()).toBe(false);
  await client.safeCall(tasksBoard, {});
  await client.safeCall(appConfig, {});
  expect(isUpdateRequired()).toBe(true);
  expect(listener).toHaveBeenCalledTimes(1);
});
