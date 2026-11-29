/**
 * The web tracker against the real default environment, in a jsdom window:
 * proof that a tracker created with `enabled: false` attaches nothing to the
 * page (History, listeners, storage, timers, network) until `setEnabled(true)`,
 * and that `setEnabled(false)` takes it all off again.
 */
import { JSDOM } from "jsdom";

import { createWebTracker } from "../index";
import { fakeTransport, settle } from "../../client/__tests__/fakes";

type Globals = { window?: unknown; document?: unknown; navigator?: unknown };

let dom: JSDOM;
let saved: Globals;

beforeEach(() => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://site.test/landing?utm_source=news" });
  const global = globalThis as Globals;
  saved = { window: global.window, document: global.document, navigator: global.navigator };
  Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value: dom.window });
  Object.defineProperty(globalThis, "document", { configurable: true, writable: true, value: dom.window.document });
  Object.defineProperty(globalThis, "navigator", { configurable: true, writable: true, value: dom.window.navigator });
});

afterEach(() => {
  for (const key of ["window", "document", "navigator"] as const) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: saved[key] });
  }
  dom.window.close();
  jest.restoreAllMocks();
});

/** The page events the tracker listens to; other code in the test process (react-native-web) adds its own. */
const TRACKER_EVENTS = new Set(["popstate", "pagehide", "visibilitychange"]);
const trackerTypes = (spy: jest.SpyInstance) =>
  spy.mock.calls.map(([type]) => type as string).filter((type) => TRACKER_EVENTS.has(type)).sort();

function spies() {
  const win = dom.window;
  return {
    windowListen: jest.spyOn(win, "addEventListener"),
    documentListen: jest.spyOn(win.document, "addEventListener"),
    windowUnlisten: jest.spyOn(win, "removeEventListener"),
    documentUnlisten: jest.spyOn(win.document, "removeEventListener"),
    getItem: jest.spyOn(win.Storage.prototype, "getItem"),
    setItem: jest.spyOn(win.Storage.prototype, "setItem"),
    removeItem: jest.spyOn(win.Storage.prototype, "removeItem"),
    setInterval: jest.spyOn(globalThis, "setInterval"),
    setTimeout: jest.spyOn(globalThis, "setTimeout"),
  };
}

it("a disabled tracker attaches nothing, reads and writes no storage, and sends nothing", async () => {
  const history = dom.window.history;
  const push = history.pushState;
  const replace = history.replaceState;
  const spy = spies();
  const fake = fakeTransport();

  const tracker = createWebTracker(
    { endpoint: "https://site.test/analytics/e", transport: fake.transport, persist: true, enabled: false },
  );
  tracker.track("ignored");
  tracker.page("/ignored");
  tracker.setEnabled(false);
  await tracker.reset();
  history.pushState(null, "", "/elsewhere");
  dom.window.dispatchEvent(new dom.window.Event("pagehide"));
  await settle();

  expect(history.pushState).toBe(push);
  expect(history.replaceState).toBe(replace);
  expect(trackerTypes(spy.windowListen)).toEqual([]);
  expect(trackerTypes(spy.documentListen)).toEqual([]);
  expect(spy.getItem).not.toHaveBeenCalled();
  expect(spy.setItem).not.toHaveBeenCalled();
  expect(spy.removeItem).not.toHaveBeenCalled();
  expect(spy.setInterval).not.toHaveBeenCalled();
  expect(spy.setTimeout).not.toHaveBeenCalled();
  expect(fake.sent).toHaveLength(0);
  tracker.destroy();
});

it("attaches on setEnabled(true) and detaches on setEnabled(false)", async () => {
  const history = dom.window.history;
  const push = history.pushState;
  const spy = spies();
  const fake = fakeTransport();
  const tracker = createWebTracker({
    endpoint: "https://site.test/analytics/e",
    transport: fake.transport,
    enabled: false,
  });

  tracker.setEnabled(true);
  expect(history.pushState).not.toBe(push);
  expect(trackerTypes(spy.windowListen)).toEqual(["pagehide", "popstate"]);
  expect(trackerTypes(spy.documentListen)).toEqual(["visibilitychange"]);
  history.pushState(null, "", "/pricing");
  await tracker.flush();
  expect(fake.sent[0]!.batch.events.map((event) => event.path)).toEqual(["/landing", "/pricing"]);
  expect(fake.sent[0]!.batch.acquisition).toEqual({ utm_source: "news", landing_path: "/landing" });

  tracker.setEnabled(false);
  expect(history.pushState).toBe(push);
  expect(trackerTypes(spy.windowUnlisten)).toEqual(["pagehide", "popstate"]);
  expect(trackerTypes(spy.documentUnlisten)).toEqual(["visibilitychange"]);
  tracker.destroy();
});
