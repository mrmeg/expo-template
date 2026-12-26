import { Platform } from "react-native";

import { goBackOr } from "../backBehavior";

const HERE = "https://app.test/detail-hero";

function makeRouter(canGoBack: boolean) {
  return { canGoBack: () => canGoBack, back: jest.fn(), replace: jest.fn() };
}

/** Stand in for the browser: `urls` is the tab's history, the last one is open. */
function openInBrowser(urls: string[]) {
  jest.replaceProperty(Platform, "OS", "web");
  const entries = urls.map((url, index) => ({ url, index }));
  Object.assign(globalThis.window, {
    navigation: { entries: () => entries, currentEntry: entries[entries.length - 1] },
    location: { origin: "https://app.test" },
  });
}

describe("goBackOr", () => {
  const { navigation, location } = globalThis.window as unknown as Record<string, unknown>;

  afterEach(() => {
    jest.restoreAllMocks();
    Object.assign(globalThis.window, { navigation, location });
  });

  it("goes back when there is a screen to go back to", () => {
    const router = makeRouter(true);
    goBackOr(router, "/looks" as never);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("opens the fallback when there is none", () => {
    const router = makeRouter(false);
    goBackOr(router, "/looks" as never);
    expect(router.replace).toHaveBeenCalledWith("/looks");
    expect(router.back).not.toHaveBeenCalled();
  });

  it("opens the fallback on web for a page opened by its address, though the navigator has its anchor", () => {
    openInBrowser([HERE]);
    const router = makeRouter(true);
    goBackOr(router, "/looks" as never);
    expect(router.replace).toHaveBeenCalledWith("/looks");
    expect(router.back).not.toHaveBeenCalled();
  });

  it("does not leave the app on web for a page opened from another site", () => {
    openInBrowser(["https://search.test/", HERE]);
    const router = makeRouter(true);
    goBackOr(router, "/looks" as never);
    expect(router.replace).toHaveBeenCalledWith("/looks");
  });

  it("goes back on web when the previous page is the app's own", () => {
    openInBrowser(["https://app.test/looks", HERE]);
    const router = makeRouter(true);
    goBackOr(router, "/looks" as never);
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
