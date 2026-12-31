import { isAnalyticsEnabled } from "../index";
import { createLazyTracker, MAX_WAITING, RESET_TIMEOUT_MS, type AppTracker } from "../lazyTracker";

type Globals = { requestIdleCallback?: unknown };
const realIdle = (globalThis as Globals).requestIdleCallback;
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

function setup({ enabled = true } = {}) {
  const fake = { track: jest.fn(), screen: jest.fn(), reset: jest.fn(async () => {}) };
  const load = jest.fn(async () => fake as unknown as AppTracker);
  return { fake, load, analytics: createLazyTracker({ isEnabled: () => enabled, load }) };
}

beforeEach(() => {
  // Idle at once.
  (globalThis as Globals).requestIdleCallback = (run: () => void) => run();
});
afterAll(() => {
  (globalThis as Globals).requestIdleCallback = realIdle;
});

it("is off unless the flag says so", () => {
  const saved = process.env.EXPO_PUBLIC_ANALYTICS_ENABLED;
  try {
    delete process.env.EXPO_PUBLIC_ANALYTICS_ENABLED;
    expect(isAnalyticsEnabled()).toBe(false);
    for (const [flag, on] of [["", false], ["false", false], ["true", true], ["1", true]] as const) {
      process.env.EXPO_PUBLIC_ANALYTICS_ENABLED = flag;
      expect([flag, isAnalyticsEnabled()]).toEqual([flag, on]);
    }
  } finally {
    if (saved === undefined) delete process.env.EXPO_PUBLIC_ANALYTICS_ENABLED;
    else process.env.EXPO_PUBLIC_ANALYTICS_ENABLED = saved;
  }
});

it("never loads the tracker while it is off", async () => {
  const { analytics, load } = setup({ enabled: false });
  analytics.start();
  analytics.track("screen_viewed", { screen: "tasks" });
  await analytics.reset();
  await settle();
  expect(load).not.toHaveBeenCalled();
});

it("keeps what a screen reports before the root layout starts it, and loads once", async () => {
  const { analytics, load, fake } = setup();
  // A child's effects run before its parent's.
  analytics.screen("/tasks");
  analytics.track("screen_viewed", { screen: "tasks" });
  await settle();
  expect(load).not.toHaveBeenCalled();

  analytics.start();
  analytics.start();
  await settle();
  expect(load).toHaveBeenCalledTimes(1);
  expect(fake.screen).toHaveBeenCalledWith("/tasks");
  expect(fake.track.mock.calls).toEqual([["screen_viewed", { screen: "tasks" }]]);

  analytics.track("undo_pressed", { screen: "tasks" });
  expect(fake.track).toHaveBeenLastCalledWith("undo_pressed", { screen: "tasks" });
});

it("keeps a bounded number of calls", async () => {
  const { analytics, fake } = setup();
  for (let i = 0; i < MAX_WAITING + 10; i += 1) analytics.track("undo_pressed", { screen: "tasks" });
  analytics.start();
  await settle();
  expect(fake.track).toHaveBeenCalledTimes(MAX_WAITING);
});

it("tries again at the next event when the tracker did not load", async () => {
  jest.spyOn(console, "warn").mockImplementation(() => {});
  const { analytics, load, fake } = setup();
  load.mockRejectedValueOnce(new Error("chunk failed"));
  analytics.track("screen_viewed", { screen: "tasks" });
  analytics.start();
  await settle();
  expect(fake.track).not.toHaveBeenCalled();
  analytics.track("undo_pressed", { screen: "tasks" });
  await settle();
  expect(fake.track.mock.calls.map(([name]) => name)).toEqual(["screen_viewed", "undo_pressed"]);
});

describe("reset", () => {
  it("resets the tracker, and survives one that fails", async () => {
    const { analytics, fake } = setup();
    analytics.start();
    await settle();
    fake.reset.mockRejectedValueOnce(new Error("offline"));
    await expect(analytics.reset()).resolves.toBeUndefined();
    expect(fake.reset).toHaveBeenCalledTimes(1);
  });

  it("does not hold a sign-out open on a dead network", async () => {
    const { analytics, fake } = setup();
    analytics.start();
    await settle();
    fake.reset.mockReturnValueOnce(new Promise<void>(() => {}));
    jest.useFakeTimers();
    try {
      const done = analytics.reset();
      await jest.advanceTimersByTimeAsync(RESET_TIMEOUT_MS);
      await expect(done).resolves.toBeUndefined();
      expect(fake.reset).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("drops what waited for a tracker, so the next person does not send it", async () => {
    const { analytics, load, fake } = setup();
    analytics.track("screen_viewed", { screen: "tasks" });
    await analytics.reset();
    analytics.start();
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(fake.track).not.toHaveBeenCalled();
  });
});

// Checked by `bun run typecheck`, not by Jest: a directive with nothing to expect fails there.
export function clientTrackerTypes(tracker: AppTracker): void {
  const { analytics } = setup();
  analytics.track("screen_viewed", { screen: "tasks" });
  // @ts-expect-error a domain event is counted by its handler, never by a screen
  analytics.track("task_completed", { task_id: "t1" });
  // @ts-expect-error nor through the tracker itself
  tracker.track("task_completed", { task_id: "t1" });
  // @ts-expect-error an event's properties are required
  analytics.track("screen_viewed");
}
