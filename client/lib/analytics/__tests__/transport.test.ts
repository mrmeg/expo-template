import { setAuthTokenGetter } from "@/client/lib/api/authToken";

import { createAppTracker as createWeb } from "../createTracker.web";
import { trackerOptions } from "../transport";

const realFetch = globalThis.fetch;
const respond = (status: number) => {
  const mock = jest.fn(async (_url: string, _init: RequestInit) => ({ status }) as Response);
  globalThis.fetch = mock as unknown as typeof fetch;
  return mock;
};
const request = { url: "/api/analytics/e", headers: {}, body: "{}", keepalive: false };

afterEach(() => {
  globalThis.fetch = realFetch;
  setAuthTokenGetter(null);
});

it("sends the bearer token when there is one, and no user id", async () => {
  const options = trackerOptions(() => {});
  expect(options.endpoint).toBe("/api/analytics/e");
  expect(await options.headers()).toEqual({});
  setAuthTokenGetter(async () => "token-1");
  expect(await options.headers()).toEqual({ Authorization: "Bearer token-1" });
});

it("turns off on a 404 only", async () => {
  const turnOff = jest.fn();
  const { transport } = trackerOptions(turnOff);
  for (const status of [200, 429, 500]) {
    respond(status);
    expect(await transport(request)).toEqual({ status });
  }
  expect(turnOff).not.toHaveBeenCalled();
  respond(404);
  await transport(request);
  expect(turnOff).toHaveBeenCalledTimes(1);
});

it("the web tracker touches nothing where there is no page, as in a server render", () => {
  const { window: savedWindow, document: savedDocument } = globalThis as { window?: unknown; document?: unknown };
  Object.assign(globalThis, { window: undefined, document: undefined });
  const fetchMock = respond(200);
  try {
    const tracker = createWeb();
    tracker.track("screen_viewed", { screen: "tasks" });
    void tracker.flush();
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    Object.assign(globalThis, { window: savedWindow, document: savedDocument });
  }
});
