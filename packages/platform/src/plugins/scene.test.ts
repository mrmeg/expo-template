/** @jest-environment node */
import { existsSync, readFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import withIosSceneLifecycle from "./index.cjs";

const mockMods: Record<string, (config: unknown) => unknown> = {};
const mockAddSource = jest.fn();
jest.mock("expo/config-plugins", () => {
  const mod = (name: string) => (config: unknown, fn: (config: unknown) => unknown) => {
    mockMods[name] = fn;
    return config;
  };
  return {
    withAppDelegate: mod("delegate"),
    withInfoPlist: mod("plist"),
    withXcodeProject: mod("project"),
    IOSConfig: { XcodeUtils: { addBuildSourceFileToGroup: mockAddSource } },
  };
});

const template = `
class AppDelegate: ExpoAppDelegate {
  func run() {
#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window
    )
#endif
    return
  }
}
`;
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "platform-ios-scene-"));
  mkdirSync(join(root, "ios", "Example"), { recursive: true });
  withIosSceneLifecycle({ name: "Example", slug: "example" });
  mockAddSource.mockClear();
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function results<T>(name: string, modResults: T): T {
  const modRequest = { projectRoot: root, projectName: "Example", platformProjectRoot: join(root, "ios") };
  return (mockMods[name]!({ modResults, modRequest }) as { modResults: T }).modResults;
}

test("rewrites the window anchor once and rejects a missing anchor", () => {
  const first = results("delegate", { contents: template }).contents;
  expect(first).toContain("ExpoAppDelegate, ExpoReactNativeFactoryProvider");
  expect(first).not.toContain("factory.startReactNative(");
  expect(results("delegate", { contents: first }).contents).toBe(first);
  expect(() => results("delegate", { contents: "class AppDelegate: UIApplicationDelegate {}" })).toThrow("could not find");
  expect(() => results("delegate", { contents: "class AppDelegate: ExpoAppDelegate {}" })).toThrow("window/startReactNative");
});

test("preserves a manifest and existing delegate and otherwise adds the local source only once", () => {
  const custom = { UIApplicationSceneManifest: { existing: true } };
  expect(results("plist", custom)).toEqual({ UIApplicationSceneManifest: { existing: true } });
  expect(results<Record<string, unknown>>("plist", {})).toMatchObject({
    UIApplicationSceneManifest: {
      UISceneConfigurations: { UIWindowSceneSessionRoleApplication: [expect.objectContaining({
        UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).SceneDelegate",
      })] },
    },
  });
  const filename = join(root, "ios", "Example", "SceneDelegate.swift");
  const project = { hasFile: jest.fn().mockReturnValueOnce(false).mockReturnValue(true) };
  expect(existsSync(filename)).toBe(false);
  results("project", project);
  const source = readFileSync(filename, "utf8");
  expect(source).toContain("window.frame = windowScene.coordinateSpace.bounds");
  expect(source).toContain("window.makeKeyAndVisible()");
  expect(source).toContain("RCTLinkingManager.application(");
  expect(source).not.toContain("RCTLinkingManager.scene(");
  results("project", project);
  expect(readFileSync(filename, "utf8")).toBe(source);
  expect(mockAddSource).toHaveBeenCalledTimes(1);
  writeFileSync(filename, "// App-owned delegate");
  results("project", project);
  expect(readFileSync(filename, "utf8")).toBe("// App-owned delegate");
});

test("uses the delegate bundled with SDK 57 patch releases", () => {
  const expo = join(root, "node_modules", "expo");
  mkdirSync(join(expo, "ios", "AppDelegates"), { recursive: true });
  writeFileSync(join(expo, "package.json"), JSON.stringify({ name: "expo", version: "57.0.35" }));
  writeFileSync(join(expo, "ios", "AppDelegates", "ExpoAppSceneDelegate.swift"), "");
  expect(results("plist", {})).toMatchObject({
    UIApplicationSceneManifest: {
      UISceneConfigurations: { UIWindowSceneSessionRoleApplication: [
        expect.objectContaining({ UISceneDelegateClassName: "EXExpoAppSceneDelegate" }),
      ] },
    },
  });
  results("project", { hasFile: jest.fn() });
  expect(existsSync(join(root, "ios", "Example", "SceneDelegate.swift"))).toBe(false);
});

test("uses warm scene callbacks and the imported factory provider on modern Expo", () => {
  const expo = join(root, "node_modules", "expo");
  mkdirSync(join(expo, "ios", "Expo"), { recursive: true });
  writeFileSync(join(expo, "package.json"), JSON.stringify({ name: "expo", version: "58.1.0" }));
  writeFileSync(join(expo, "ios", "Expo", "ExpoAppSceneDelegate.swift"), "");
  results("project", { hasFile: () => false });
  const source = readFileSync(join(root, "ios", "Example", "SceneDelegate.swift"), "utf8");
  expect(source).toContain("RCTLinkingManager.scene(scene, openURLContexts: [context])");
  expect(source).not.toContain("protocol ExpoReactNativeFactoryProvider");
});
