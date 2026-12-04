import {
  SCROLL_MEMORY_PATH_LIMIT,
  collectRouteKeys,
  createScrollMemory,
  focusedRouteKey,
  forgetRemovedRoutes,
  rememberScroll,
  scrollTargetFor,
  type NavigationStateLike,
} from "../scrollMemory";

const explore = { key: "index-1", path: "/" };
const formDemo = { key: "form-demo-7", path: "/form-demo" };

describe("per-route scroll memory", () => {
  it("restores the offset a screen was left at when it comes back", () => {
    const memory = createScrollMemory();
    rememberScroll(memory, explore, 700.4);
    rememberScroll(memory, formDemo, 120);
    expect(scrollTargetFor(memory, explore, { traversal: true })).toBe(700);
    expect(scrollTargetFor(memory, explore, { traversal: false })).toBe(700);
  });

  it("keeps the latest offset, never a negative one", () => {
    const memory = createScrollMemory();
    rememberScroll(memory, explore, 300);
    rememberScroll(memory, explore, -12);
    expect(scrollTargetFor(memory, explore, { traversal: false })).toBe(0);
  });

  it("starts a pushed screen at the top", () => {
    const memory = createScrollMemory();
    rememberScroll(memory, explore, 700);
    expect(scrollTargetFor(memory, formDemo, { traversal: false })).toBe(0);
  });

  it("starts a screen pushed again from a link at the top, even on a path seen before", () => {
    const memory = createScrollMemory();
    rememberScroll(memory, formDemo, 450);
    forgetRemovedRoutes(memory, new Set([explore.key]));
    const again = { key: "form-demo-9", path: "/form-demo" };
    expect(scrollTargetFor(memory, again, { traversal: false })).toBe(0);
  });

  it("restores by path on a history traversal to a screen that was popped", () => {
    const memory = createScrollMemory();
    rememberScroll(memory, formDemo, 450);
    // Back popped the screen; forward re-creates it under a new key.
    forgetRemovedRoutes(memory, new Set([explore.key]));
    const recreated = { key: "form-demo-12", path: "/form-demo" };
    expect(scrollTargetFor(memory, recreated, { traversal: true })).toBe(450);
  });

  it("forgets keys of routes the navigator dropped, keeps live ones", () => {
    const memory = createScrollMemory();
    rememberScroll(memory, explore, 700);
    rememberScroll(memory, formDemo, 120);
    forgetRemovedRoutes(memory, new Set([explore.key]));
    expect(memory.byKey.has(formDemo.key)).toBe(false);
    expect(memory.byKey.get(explore.key)).toBe(700);
    expect(memory.byPath.get(formDemo.path)).toBe(120);
  });

  it("caps remembered paths, dropping the least recently used", () => {
    const memory = createScrollMemory();
    rememberScroll(memory, { key: "k-first", path: "/first" }, 10);
    for (let i = 0; i < SCROLL_MEMORY_PATH_LIMIT; i++) {
      rememberScroll(memory, { key: `k${i}`, path: `/p${i}` }, i);
    }
    expect(memory.byPath.size).toBe(SCROLL_MEMORY_PATH_LIMIT);
    expect(memory.byPath.has("/first")).toBe(false);
    // Touching a path makes it the most recent.
    rememberScroll(memory, { key: "k0", path: "/p0" }, 5);
    rememberScroll(memory, { key: "k-new", path: "/new" }, 1);
    expect(memory.byPath.has("/p0")).toBe(true);
    expect(memory.byPath.has("/p1")).toBe(false);
  });
});

describe("navigation state reading", () => {
  const state: NavigationStateLike = {
    index: 0,
    routes: [
      {
        key: "main-1",
        state: {
          index: 1,
          routes: [
            { key: "tabs-1", state: { index: 0, routes: [{ key: "index-1" }, { key: "profile-1" }] } },
            { key: "form-demo-7" },
          ],
        },
      },
    ],
  };

  it("finds the deepest focused route", () => {
    expect(focusedRouteKey(state)).toBe("form-demo-7");
    expect(focusedRouteKey({ index: 0, routes: [{ key: "a", state: { index: 1, routes: [{ key: "b" }, { key: "c" }] } }] })).toBe("c");
  });

  it("has no key before the navigator has state", () => {
    expect(focusedRouteKey(undefined)).toBeUndefined();
    expect(focusedRouteKey({ routes: [] })).toBeUndefined();
  });

  it("collects every route key, focused or underneath", () => {
    expect([...collectRouteKeys(state)].sort()).toEqual(["form-demo-7", "index-1", "main-1", "profile-1", "tabs-1"]);
    expect(collectRouteKeys(undefined).size).toBe(0);
  });
});
