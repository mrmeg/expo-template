/**
 * `@mrmeg/expo-ui/jest-setup`: what an app's Jest needs to import and render
 * the kit under jest-expo. List it in Jest's `setupFiles`:
 *
 *   setupFiles: ["@mrmeg/expo-ui/jest-setup"],
 *
 * It stubs three peers the kit loads at import or render, each of which fails
 * under Jest without one:
 *
 * - `react-native-reanimated`, which the kit's `.native` motion files import.
 *   Reanimated 4.7 cannot be imported under Jest at all, its own
 *   `react-native-reanimated/mock` included: its native initializer calls
 *   `setCSSEventHandler`, which the Jest module throws on. A plain `View`
 *   stands in for `Animated.View`, so CSS transitions never run and
 *   `onTransitionEnd` never fires (`usePresence` unmounts on its timer), and
 *   shared values settle at once: `withTiming` returns its target and reports
 *   the animation finished.
 * - `@react-native-async-storage/async-storage`, which the theme store
 *   persists to: the package's own Jest mock.
 * - `react-native-keyboard-controller`, which the keyboard-aware components
 *   use: the package's own Jest mock.
 *
 * An app's own `jest.mock` of any of these, in a later setup file or a test,
 * replaces the one here. Plain CommonJS, so Jest runs it untransformed from
 * `node_modules`.
 */

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("react-native-keyboard-controller", () => require("react-native-keyboard-controller/jest"));

jest.mock("react-native-reanimated", () => {
  const { useRef } = require("react");
  return {
    __esModule: true,
    default: { View: require("react-native").View },
    Easing: { bezier: () => (t) => t },
    runOnJS: (fn) => fn,
    useAnimatedStyle: (style) => style(),
    useSharedValue: (initial) => {
      const ref = useRef(null);
      if (!ref.current) {
        const shared = {
          value: initial,
          get: () => shared.value,
          set: (next) => {
            shared.value = next;
          },
        };
        ref.current = shared;
      }
      return ref.current;
    },
    withTiming: (target, _config, done) => {
      if (done) done(true);
      return target;
    },
  };
});
