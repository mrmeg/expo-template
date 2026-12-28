/**
 * Entry points a consumer may load in plain Node (a script, a server, a test
 * without the React Native preset), where `react-native` cannot be imported:
 * its entry file is Flow, not JavaScript.
 *
 * The release smoke test loads the same list from the packed tarball
 * (`runtimeSafeEntrypoints` in `scripts/check-package-consumer.mjs`), but it
 * runs only when a version is published. This catches the import in a pull
 * request. Keep the two lists the same.
 */
const NODE_SAFE_ENTRYPOINTS = [
  "constants/spacing",
  "constants/motion",
  "components/keyboardFocusRegistry",
  "state/notify",
  "state/globalUIStore",
  "state/SsrViewportContext",
  "lib/floatingOverlays",
];

describe("entry points that load in plain Node", () => {
  it.each(NODE_SAFE_ENTRYPOINTS)("%s does not load react-native", (entrypoint) => {
    jest.isolateModules(() => {
      jest.doMock("react-native", () => {
        throw new Error(`${entrypoint} must not load react-native`);
      });
      expect(() => require(`../${entrypoint}`)).not.toThrow();
    });
  });
});
