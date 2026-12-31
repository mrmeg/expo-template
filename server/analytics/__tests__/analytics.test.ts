/**
 * @jest-environment node
 *
 * Analytics on a blank `.env`: no server, no connection, a plain 404.
 */
import * as route from "@/app/api/analytics/[...path]+api";
import { getAnalyticsServer } from "@/server/analytics/server";
import { analyticsTrack, track } from "@/server/analytics/track";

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

test("the route answers 404, which turns a tracker off, with the CORS policy", async () => {
  const response = await route.POST(
    new Request("http://localhost/api/analytics/e", {
      method: "POST",
      headers: { origin: "http://localhost:8081" },
      body: "{}",
    }),
  );
  expect(response.status).toBe(404);
  expect(response.headers.get("access-control-allow-origin")).toBe("http://localhost:8081");
});

test("a delivery with nowhere to go is not an error", async () => {
  await expect(
    analyticsTrack.handler(
      { name: "task_created", userId: null, properties: {}, occurredAt: new Date().toISOString() },
      { id: crypto.randomUUID(), attempt: 1 },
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
