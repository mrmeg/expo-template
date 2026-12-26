import { JSDOM } from "jsdom";

import { preloadWhenIdle } from "../overlayPrimitives/idlePreload";

const { window: dom } = new JSDOM("<!doctype html>");
Object.assign(globalThis, { window: dom, document: dom.document, navigator: dom.navigator });

function browser({ saveData = false }: { saveData?: boolean } = {}) {
  const idle: (() => void)[] = [];
  window.requestIdleCallback = ((callback: () => void) => idle.push(callback)) as unknown as typeof window.requestIdleCallback;
  window.cancelIdleCallback = (id) => {
    idle[Number(id) - 1] = () => {};
  };
  jest.spyOn(document, "readyState", "get").mockReturnValue("complete");
  Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData } });
  return { goIdle: () => idle.forEach((callback) => callback()) };
}

describe("preloadWhenIdle", () => {
  it("loads once the page is idle, not before", () => {
    const { goIdle } = browser();
    const load = jest.fn();
    preloadWhenIdle(load);
    expect(load).not.toHaveBeenCalled();
    goIdle();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("never loads when the visitor saves data", () => {
    const { goIdle } = browser({ saveData: true });
    const load = jest.fn();
    preloadWhenIdle(load);
    goIdle();
    expect(load).not.toHaveBeenCalled();
  });

  it("does nothing after it is cancelled", () => {
    const { goIdle } = browser();
    const load = jest.fn();
    preloadWhenIdle(load)();
    goIdle();
    expect(load).not.toHaveBeenCalled();
  });

  it("waits for a page that is still loading", () => {
    const { goIdle } = browser();
    jest.spyOn(document, "readyState", "get").mockReturnValue("interactive");
    const load = jest.fn();
    preloadWhenIdle(load);
    goIdle();
    expect(load).not.toHaveBeenCalled();
    window.dispatchEvent(new dom.Event("load"));
    goIdle();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
