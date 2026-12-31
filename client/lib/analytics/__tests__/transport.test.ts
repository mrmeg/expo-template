import type { KeyValueStorage } from "@mrmeg/expo-analytics";

import { setAuthTokenGetter } from "@/client/lib/api/authToken";

import { ANALYTICS_NOT_CONFIGURED } from "@/core/analytics/events";

import { createAppTracker as createWeb } from "../createTracker.web";
import { trackerOptions } from "../transport";

/** Nobody's queue: every request may go. */
const anyone = { authorize: async () => {} };
const owner = { ...anyone, restore: async (storage: KeyValueStorage) => storage };
const realFetch = globalThis.fetch;
const respond = (status: number, body = "") => {
  const mock = jest.fn(
    async (_url: string, _init: RequestInit) => ({ status, json: async () => JSON.parse(body) }) as Response,
  );
  globalThis.fetch = mock as unknown as typeof fetch;
  return mock;
};
const request = { url: "/api/analytics/e", headers: {}, body: "{}", keepalive: false };

afterEach(() => {
  globalThis.fetch = realFetch;
  setAuthTokenGetter(null);
});

it("sends the bearer token when there is one, and no user id", async () => {
  const options = trackerOptions(() => {}, anyone);
  expect(options.endpoint).toBe("/api/analytics/e");
  expect(await options.headers()).toEqual({});
  setAuthTokenGetter(async () => "token-1");
  expect(await options.headers()).toEqual({ Authorization: "Bearer token-1" });
});

it("turns off only when the route says it has no database", async () => {
  const turnOff = jest.fn();
  const { transport } = trackerOptions(turnOff, anyone);
  for (const status of [200, 429, 500]) {
    respond(status);
    expect(await transport(request)).toEqual({ status });
  }
  // A proxy's page, or a deployment without the route: kept and tried again, which the tracker does for a 503.
  for (const body of ["<h1>Not found</h1>", "null", '{"error":"not_found"}']) {
    respond(404, body);
    expect(await transport(request)).toEqual({ status: 503 });
  }
  // A refused token is not the events' fault: they go again with the next one.
  respond(401, '{"error":"unauthenticated"}');
  expect(await transport(request)).toEqual({ status: 503 });
  expect(turnOff).not.toHaveBeenCalled();
  respond(404, JSON.stringify({ error: ANALYTICS_NOT_CONFIGURED }));
  await transport(request);
  expect(turnOff).toHaveBeenCalledTimes(1);
});

it("the web tracker touches nothing where there is no page, as in a server render", () => {
  const { window: savedWindow, document: savedDocument } = globalThis as { window?: unknown; document?: unknown };
  Object.assign(globalThis, { window: undefined, document: undefined });
  const fetchMock = respond(200);
  try {
    const tracker = createWeb({ landingRoute: undefined, owner });
    tracker.track("screen_viewed", { screen: "tasks" });
    void tracker.flush();
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    Object.assign(globalThis, { window: savedWindow, document: savedDocument });
  }
});

it("the web tracker sends route patterns, never the address it is on", async () => {
  const saved = { window: globalThis.window, document: globalThis.document };
  const go = () => {};
  const page = {
    location: { href: "https://app.example/looks/secret-token?key=secret-query" },
    history: { pushState: go, replaceState: go },
    addEventListener: go,
    removeEventListener: go,
    innerWidth: 1280,
  };
  Object.assign(globalThis, { window: page, document: { ...page, referrer: "", visibilityState: "visible" } });
  const fetchMock = respond(200);
  try {
    const tracker = createWeb({ landingRoute: "/looks/[id]", owner });
    tracker.page("/looks/[id]");
    // What the browser's history says is not read.
    page.location.href = "https://app.example/looks/secret-other";
    page.history.pushState();
    tracker.track("undo_pressed", { screen: "tasks" });
    await tracker.flush();
    tracker.setEnabled(false);
  } finally {
    Object.assign(globalThis, saved);
  }
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const sent = String(fetchMock.mock.calls[0]![1].body);
  expect(sent).not.toContain("secret");
  const batch = JSON.parse(sent);
  expect(batch.acquisition).toEqual({ landing_path: "/looks/[id]" });
  expect(batch.events.map((event: { name: string; path: string }) => [event.name, event.path])).toEqual([
    ["$pageview", "/looks/[id]"],
    ["undo_pressed", "/looks/[id]"],
  ]);
});
