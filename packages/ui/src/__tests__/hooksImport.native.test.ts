/**
 * Importing `@mrmeg/expo-ui/hooks` does no animation work: nothing in the
 * entry calls into Reanimated (or builds an easing curve) at load time, so an
 * app that sets Reanimated up its own way in tests, or not at all, can still
 * import the hooks. The work happens on first use.
 *
 * The Reanimated stand-in below lets the entry read any export but throws on
 * any call, the way a half-configured mock or an uninitialised native module
 * does. Each entry is loaded in its own module registry with it.
 */

/** Any property read gives another stand-in; any call throws. */
function throwingStandIn(path: string): unknown {
  const target = function reanimatedStandIn() {};
  return new Proxy(target, {
    get(_target, key) {
      if (key === "__esModule") return true;
      if (typeof key === "symbol") return undefined;
      return throwingStandIn(`${path}.${key}`);
    },
    apply() {
      throw new Error(`react-native-reanimated was called at import time: ${path}()`);
    },
    construct() {
      throw new Error(`react-native-reanimated was constructed at import time: new ${path}()`);
    },
  });
}

function loadWithThrowingReanimated(specifier: string): unknown {
  let loaded: unknown;
  jest.isolateModules(() => {
    jest.doMock("react-native-reanimated", () => throwingStandIn("Reanimated"));
    loaded = require(specifier);
  });
  return loaded;
}

describe("importing the kit with a Reanimated that throws on any call", () => {
  it("the stand-in throws when called (so the checks below can fail)", () => {
    const reanimated = throwingStandIn("Reanimated") as { Easing: { bezier: (...args: number[]) => unknown } };
    expect(() => reanimated.Easing.bezier(0.42, 0, 0.58, 1)).toThrow(
      "react-native-reanimated was called at import time: Reanimated.Easing.bezier()",
    );
  });

  it.each([
    "@mrmeg/expo-ui/hooks",
    "@mrmeg/expo-ui/hooks/useCollapse",
    "@mrmeg/expo-ui/lib",
    "@mrmeg/expo-ui/components",
    "@mrmeg/expo-ui",
  ])("imports %s", (entry) => {
    expect(() => loadWithThrowingReanimated(entry)).not.toThrow();
  });

  it("reached the native collapse hook, the one that imports Reanimated", () => {
    const hooks = loadWithThrowingReanimated("@mrmeg/expo-ui/hooks") as { useCollapse?: unknown };
    expect(typeof hooks.useCollapse).toBe("function");
  });
});
