/** @jest-environment node */
import { existsSync, readFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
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

// The real files where this repo has them: what the plugin meets on a clean prebuild.
const expoDir = dirname(require.resolve("expo/package.json"));
const stockDelegate = execFileSync("tar", ["xzOf", join(expoDir, "template.tgz"), "package/ios/HelloWorld/SceneDelegate.swift"], { encoding: "utf8" });
const stockAppDelegate = execFileSync("tar", ["xzOf", join(expoDir, "template.tgz"), "package/ios/HelloWorld/AppDelegate.swift"], { encoding: "utf8" });

test.each(["ios/Expo", "ios/AppDelegates"])("sizes the window in a subclass of the delegate in %s", (dir) => {
  const expo = join(root, "node_modules", "expo");
  mkdirSync(join(expo, dir), { recursive: true });
  writeFileSync(join(expo, "package.json"), JSON.stringify({ name: "expo" }));
  writeFileSync(join(expo, dir, "ExpoAppSceneDelegate.swift"), "");
  const filename = join(root, "ios", "Example", "SceneDelegate.swift");
  writeFileSync(filename, stockDelegate);
  const project = { hasFile: () => true };
  results("project", project);
  const source = readFileSync(filename, "utf8");
  expect(source).toContain("class SceneDelegate: ExpoAppSceneDelegate");
  expect(source).toContain("window.frame = windowScene.coordinateSpace.bounds");
  results("project", project);
  expect(readFileSync(filename, "utf8")).toBe(source);
  expect(mockAddSource).not.toHaveBeenCalled();

  const edited = stockDelegate.replace(/\}\s*$/, "  override func sceneDidBecomeActive(_ scene: UIScene) {}\n}\n");
  writeFileSync(filename, edited);
  results("project", project);
  expect(readFileSync(filename, "utf8")).toBe(edited);
});

test("the delegate Expo ships still assigns the window before it starts React Native", () => {
  const upstream = readFileSync(join(expoDir, "ios", "Expo", "ExpoAppSceneDelegate.swift"), "utf8");
  expect(upstream).toContain("open var window: UIWindow?");
  expect(upstream.indexOf("self.window = window")).toBeGreaterThan(0);
  expect(upstream.indexOf("self.window = window")).toBeLessThan(upstream.indexOf("factory.startReactNative("));
});

test("leaves the template's AppDelegate alone, and a manifest naming Expo's delegate moves to the local one", () => {
  expect(results("delegate", { contents: stockAppDelegate }).contents).toBe(stockAppDelegate);
  const scene = (name: string) => ({ UIApplicationSceneManifest: { UISceneConfigurations: {
    UIWindowSceneSessionRoleApplication: [expect.objectContaining({ UISceneDelegateClassName: name })],
  } } });
  const named = { UIApplicationSceneManifest: { UISceneConfigurations: {
    UIWindowSceneSessionRoleApplication: [{ UISceneDelegateClassName: "EXExpoAppSceneDelegate" }],
  } } };
  expect(results("plist", named)).toMatchObject(scene("$(PRODUCT_MODULE_NAME).SceneDelegate"));
});
