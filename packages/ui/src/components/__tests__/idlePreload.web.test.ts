import { JSDOM } from "jsdom";

import { preloadWhenIdle } from "../overlayPrimitives/idlePreload";

const { window: dom } = new JSDOM("<!doctype html>");
Object.assign(globalThis, { window: dom, document: dom.document, navigator: dom.navigator });

function browser({ touch, saveData = false }: { touch: boolean; saveData?: boolean }) {
  const idle: (() => void)[] = [];
  window.matchMedia = ((query: string) => ({ matches: touch && query === "(hover: none)" })) as typeof window.matchMedia;
  window.requestIdleCallback = ((callback: () => void) => idle.push(callback)) as unknown as typeof window.requestIdleCallback;
  window.cancelIdleCallback = (id) => {
    idle[Number(id) - 1] = () => {};
  };
  jest.spyOn(document, "readyState", "get").mockReturnValue("complete");
  Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData } });
  return { goIdle: () => idle.forEach((callback) => callback()) };
}

describe("preloadWhenIdle", () => {
  it("loads on a touch screen once the page is idle, not before", () => {
    const { goIdle } = browser({ touch: true });
    const load = jest.fn();
    preloadWhenIdle(load);
    expect(load).not.toHaveBeenCalled();
    goIdle();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["with a mouse, whose hover starts it", { touch: false }],
    ["when the visitor saves data", { touch: true, saveData: true }],
  ])("never loads %s", (_name, visitor) => {
    const { goIdle } = browser(visitor);
    const load = jest.fn();
    preloadWhenIdle(load);
    goIdle();
    expect(load).not.toHaveBeenCalled();
  });

  it("does nothing after it is cancelled", () => {
    const { goIdle } = browser({ touch: true });
    const load = jest.fn();
    preloadWhenIdle(load)();
    goIdle();
    expect(load).not.toHaveBeenCalled();
  });

  it("waits for a page that is still loading", () => {
    const { goIdle } = browser({ touch: true });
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
