import { MAX_WAITING, RETRY_AFTER_MS, createLazyReporter, type LazyReporterOptions } from "../lazyReporter";

type Sdk = { captureException: jest.Mock; setUser: jest.Mock };

/** A browser window: its events, and an idle callback run by hand. */
function fakeWindow({ idle = true } = {}) {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  const idleCallbacks: { run: () => void; timeout?: number }[] = [];
  const of = (type: string) => listeners.get(type) ?? new Set();
  return {
    window: {
      addEventListener: (type: string, listener: (event: unknown) => void) =>
        void listeners.set(type, of(type).add(listener)),
      removeEventListener: (type: string, listener: (event: unknown) => void) => void of(type).delete(listener),
      ...(idle && {
        requestIdleCallback: (run: () => void, options?: { timeout: number }) =>
          void idleCallbacks.push({ run, timeout: options?.timeout }),
      }),
    },
    fire: (type: string, event: unknown) => [...of(type)].forEach((listener) => listener(event)),
    listening: () => of("error").size + of("unhandledrejection").size,
    idleCallbacks,
  };
}

const realWindow = globalThis.window;
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

/** A reporter in a fresh page, with a `load` that fails while `online` is false. */
function page(options: Partial<LazyReporterOptions<Sdk>> = {}, windowOptions?: { idle: boolean }) {
  const browser = fakeWindow(windowOptions);
  globalThis.window = browser.window as unknown as typeof globalThis.window;
  const sdk: Sdk = { captureException: jest.fn(), setUser: jest.fn() };
  const network = { online: true };
  const load = jest.fn(async () => {
    if (!network.online) throw new Error("Loading module sentry.js failed.");
    return sdk;
  });
  const onProblem = jest.fn();
  const reporter = createLazyReporter<Sdk>({ isEnabled: () => true, load, onProblem, ...options });
  return { reporter, browser, sdk, network, load, onProblem };
}

let now = 1_800_000_000_000;
beforeEach(() => {
  jest.spyOn(Date, "now").mockImplementation(() => now);
});
afterEach(() => {
  jest.restoreAllMocks();
  globalThis.window = realWindow;
});

describe("when the SDK loads", () => {
  it("waits for the browser to be idle, once, however often setup is called", async () => {
    const { reporter, browser, load } = page();
    reporter.setup();
    reporter.setup();

    expect(load).not.toHaveBeenCalled();
    expect(browser.idleCallbacks.map(({ timeout }) => timeout)).toEqual([3000]);
    browser.idleCallbacks[0].run();
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("falls back to a timer where there is no requestIdleCallback", async () => {
    jest.useFakeTimers({ doNotFake: ["setImmediate"] });
    const { reporter, load } = page({}, { idle: false });
    reporter.setup();
    jest.advanceTimersByTime(1499);
    expect(load).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(load).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it("loads at once for a call, and only once for several", async () => {
    const { reporter, sdk, load } = page();
    reporter.use((loaded) => loaded.captureException("a"));
    reporter.use((loaded) => loaded.captureException("b"));
    await settle();

    expect(load).toHaveBeenCalledTimes(1);
    expect(sdk.captureException.mock.calls).toEqual([["a"], ["b"]]);
  });

  it("runs a call straight away once it is there", async () => {
    const { reporter, sdk } = page();
    reporter.use(() => {});
    await settle();
    reporter.use((loaded) => loaded.captureException("now"));

    expect(sdk.captureException.mock.calls).toEqual([["now"]]);
  });
});

describe("what happens before the SDK is there", () => {
  it("replays errors, rejections and calls in the order they came", async () => {
    const { reporter, browser, sdk } = page();
    const order: unknown[] = [];
    sdk.captureException.mockImplementation((error) => order.push(error));
    sdk.setUser.mockImplementation((user) => order.push(user));
    reporter.setup();
    browser.fire("error", { error: "thrown", message: "Uncaught thrown" });
    browser.fire("error", { error: null, message: "Script error." });
    browser.fire("unhandledrejection", { reason: "rejected" });
    reporter.use((loaded) => loaded.setUser("user"));
    await settle();

    expect(order).toEqual(["thrown", "Script error.", "rejected", "user"]);
  });

  it("leaves the page alone for an early error: it goes with the idle load", async () => {
    const { reporter, browser, load } = page();
    reporter.setup();
    browser.fire("error", { error: "early" });
    await settle();
    expect(load).not.toHaveBeenCalled();
  });

  it("stops listening once the SDK does so itself, or every error is sent twice", async () => {
    const { reporter, browser, sdk } = page();
    reporter.setup();
    expect(browser.listening()).toBe(2);
    browser.idleCallbacks[0].run();
    await settle();

    expect(browser.listening()).toBe(0);
    expect(sdk.captureException).not.toHaveBeenCalled();
  });

  it("keeps the first errors when a page throws in a loop", async () => {
    const { reporter, browser, sdk } = page();
    reporter.setup();
    for (let index = 0; index < MAX_WAITING + 5; index += 1) browser.fire("error", { error: index });
    browser.idleCallbacks[0].run();
    await settle();

    expect(sdk.captureException).toHaveBeenCalledTimes(MAX_WAITING);
    expect(sdk.captureException).toHaveBeenLastCalledWith(MAX_WAITING - 1);
  });
});

describe("a load that fails", () => {
  it("is tried again at a later call, which also delivers what was waiting", async () => {
    const { reporter, sdk, network, load, onProblem } = page();
    network.online = false;
    reporter.use((loaded) => loaded.captureException("offline"));
    await settle();
    expect(onProblem).toHaveBeenCalledTimes(1);

    network.online = true;
    now += RETRY_AFTER_MS;
    reporter.use((loaded) => loaded.captureException("back"));
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    expect(sdk.captureException.mock.calls).toEqual([["offline"], ["back"]]);
  });

  it("is tried again at the next uncaught error too", async () => {
    const { reporter, browser, sdk, network } = page();
    network.online = false;
    reporter.setup();
    browser.idleCallbacks[0].run();
    await settle();

    network.online = true;
    now += RETRY_AFTER_MS;
    browser.fire("error", { error: "later" });
    await settle();
    expect(sdk.captureException.mock.calls).toEqual([["later"]]);
    expect(browser.listening()).toBe(0);
  });

  it("is not tried for every error of a loop, and not given up on once nothing more is kept", async () => {
    const { reporter, sdk, network, load } = page();
    network.online = false;
    for (let index = 0; index < MAX_WAITING + 5; index += 1) {
      reporter.use((loaded) => loaded.captureException(index));
      await settle();
    }
    expect(load).toHaveBeenCalledTimes(1);

    network.online = true;
    now += RETRY_AFTER_MS;
    reporter.use((loaded) => loaded.captureException("dropped"));
    await settle();
    expect(sdk.captureException).toHaveBeenCalledTimes(MAX_WAITING);
  });
});

describe("staying out of the app's way", () => {
  it("does nothing while disabled: no listener, no load", async () => {
    const { reporter, browser, load } = page({ isEnabled: () => false });
    reporter.setup();
    reporter.use((loaded) => loaded.captureException("x"));
    await settle();

    expect(browser.listening()).toBe(0);
    expect(browser.idleCallbacks).toEqual([]);
    expect(load).not.toHaveBeenCalled();
  });

  it("never throws from a call, before or after the load, and still runs the next one", async () => {
    const { reporter, sdk, onProblem } = page();
    const broken = () => {
      throw new Error("bad context");
    };
    reporter.use(broken);
    reporter.use((loaded) => loaded.captureException("fine"));
    await settle();
    expect(() => reporter.use(broken)).not.toThrow();

    expect(sdk.captureException.mock.calls).toEqual([["fine"]]);
    expect(onProblem).toHaveBeenCalledTimes(2);
  });
});
