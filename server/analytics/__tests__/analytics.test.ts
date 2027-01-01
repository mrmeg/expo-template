/**
 * @jest-environment node
 *
 * Analytics on a blank `.env`: no server, no connection, a plain 404.
 */
import type { AnalyticsServer } from "@mrmeg/expo-analytics/server";

import * as route from "@/app/api/analytics/[...path]+api";
import { ANALYTICS_NOT_CONFIGURED } from "@/core/analytics/events";
import { createAnalyticsRouteHandler } from "@/server/analytics/http";
import { ANALYTICS_RETENTION_DAYS, startAnalyticsPruning } from "@/server/analytics/prune";
import { getAnalyticsServer } from "@/server/analytics/server";
import { analyticsTrack, track } from "@/server/analytics/track";
import { setTokenVerifier } from "@/server/api/shared/auth";
import { resetAuthBootstrap } from "@/server/api/shared/authBootstrap";
import { getOpsRuntime, resetOpsRuntime } from "@/server/ops/runtime";

const saved = process.env.DATABASE_URL;
beforeEach(() => {
  delete process.env.DATABASE_URL;
});
afterAll(() => {
  if (saved !== undefined) process.env.DATABASE_URL = saved;
});

test("there is no analytics server without DATABASE_URL", () => {
  expect(getAnalyticsServer({})).toBeNull();
  expect(getAnalyticsServer({ DATABASE_URL: "  " })).toBeNull();
});

test("the route answers a 404 that names itself, which turns a tracker off, with the CORS policy", async () => {
  const response = await route.POST(
    new Request("http://localhost/api/analytics/e", {
      method: "POST",
      headers: { origin: "http://localhost:8081" },
      body: "{}",
    }),
  );
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: ANALYTICS_NOT_CONFIGURED });
  expect(response.headers.get("access-control-allow-origin")).toBe("http://localhost:8081");
});

test("a delivery with nowhere to go is not an error", async () => {
  await expect(
    analyticsTrack.handler(
      { name: "task_created", userId: null, properties: {}, occurredAt: new Date().toISOString() },
      { id: crypto.randomUUID(), attempt: 1, enqueue: () => "" },
    ),
  ).resolves.toBeUndefined();
});

test("track queues the caller, the surface and the call's time", () => {
  const enqueue = jest.fn();
  const now = new Date("2026-11-29T10:00:00.000Z");
  track(
    { identity: null, caller: { surface: "widget" }, effects: { enqueue }, now: () => now },
    "task_created",
    { task_id: "t1" },
  );
  expect(enqueue).toHaveBeenCalledWith(analyticsTrack, {
    name: "task_created",
    userId: null,
    properties: { task_id: "t1", surface: "widget" },
    occurredAt: now.toISOString(),
  });
});

describe("pruning", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("runs every hour, one at a time, and outlives a failure", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    let finish = () => {};
    const prune = jest
      .fn(async () => ({ events: 0, sessions: 0 }))
      .mockRejectedValueOnce(new Error("no such table"))
      .mockImplementationOnce(() => new Promise((resolve) => (finish = () => resolve({ events: 0, sessions: 0 }))));
    const stop = startAnalyticsPruning({ prune });
    const hour = () => jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    await hour();
    expect(prune).toHaveBeenCalledWith({ olderThanDays: ANALYTICS_RETENTION_DAYS });
    expect(warn).toHaveBeenCalledTimes(1);
    await hour();
    await hour();
    expect(prune).toHaveBeenCalledTimes(2);
    finish();
    await hour();
    expect(prune).toHaveBeenCalledTimes(3);
    stop();
    await hour();
    expect(prune).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });

  test("starts and stops with the operations runtime", async () => {
    // Nothing connects until a query runs, and none does.
    const env = { DATABASE_URL: "postgres://nobody@127.0.0.1:1/none" };
    const prune = jest.spyOn(getAnalyticsServer(env)!, "prune").mockResolvedValue({ events: 0, sessions: 0 });
    const runtime = getOpsRuntime(env)!;
    jest.spyOn(runtime, "sweep").mockResolvedValue(undefined as never);
    jest.spyOn(runtime, "prune").mockResolvedValue(undefined as never);
    await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(prune).toHaveBeenCalledTimes(1);
    await resetOpsRuntime();
    await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(prune).toHaveBeenCalledTimes(1);
  });
});

test("a token that is not accepted is a 401, and never an anonymous visitor's events", async () => {
  const handle = jest.fn(async () => Response.json({}));
  const ask = createAnalyticsRouteHandler(() => ({ handle }) as unknown as AnalyticsServer);
  const post = (headers: Record<string, string>) =>
    ask(new Request("http://localhost/api/analytics/e", { method: "POST", headers, body: "{}" }));
  const verify = jest.fn(async (token: string) => {
    if (token !== "good") throw new Error("expired");
    return { userId: "user_a", email: "a@example.com" };
  });
  setTokenVerifier({ verify });
  try {
    expect((await post({ authorization: "Bearer stale" })).status).toBe(401);
    expect(handle).not.toHaveBeenCalled();
    expect((await post({ authorization: "Bearer good" })).status).toBe(200);
    expect((await post({})).status).toBe(200);
    expect(handle).toHaveBeenCalledTimes(2);
  } finally {
    resetAuthBootstrap();
  }
});
