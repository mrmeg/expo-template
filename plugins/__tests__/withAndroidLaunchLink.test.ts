import path from "node:path";

import appConfigFn from "../../app.config";

const withAndroidLaunchLink = require("../withAndroidLaunchLink") as (config: unknown) => unknown;

const ROOT = path.resolve(__dirname, "../..");

type ActivityMod = (config: {
  modRequest: unknown;
  modResults: { path: string; language: string; contents: string };
}) => Promise<{ modResults: { contents: string } }>;

// The line Expo's template has and the plugin goes after.
const ACTIVITY = `package com.example.app

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"

  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper()
  }
}
`;

function activityModOf(config: unknown): ActivityMod {
  const mod = (config as { mods?: { android?: { mainActivity?: ActivityMod } } }).mods?.android?.mainActivity;
  expect(typeof mod).toBe("function");
  return mod!;
}

async function apply(mod: ActivityMod, contents: string): Promise<string> {
  const result = await mod({
    modRequest: { platform: "android", modName: "mainActivity", projectRoot: ROOT, platformProjectRoot: ROOT },
    modResults: { path: "MainActivity.kt", language: "kt", contents },
  });
  return result.modResults.contents;
}

const own = () => activityModOf(withAndroidLaunchLink({ name: "test", slug: "test" }));

describe("withAndroidLaunchLink", () => {
  it("keeps the new intent while React has not started, then hands it on", async () => {
    const contents = await apply(own(), ACTIVITY);

    const keeps = contents.indexOf("currentReactContext == null) setIntent(intent)");
    expect(keeps).toBeGreaterThan(-1);
    expect(keeps).toBeLessThan(contents.indexOf("super.onNewIntent(intent)"));
    // Nothing else of the activity is touched.
    expect(contents.replace(/\n {2}\/\*\*[\s\S]*?super\.onNewIntent\(intent\)\n {2}\}\n/, "")).toBe(ACTIVITY);
  });

  it("adds it once", async () => {
    const once = await apply(own(), ACTIVITY);
    expect(await apply(own(), once)).toBe(once);
  });

  it("stops the build when Expo's activity no longer has the line it goes after", async () => {
    await expect(apply(own(), "class MainActivity")).rejects.toThrow("withAndroidLaunchLink");
  });

  it("is applied by the app config", async () => {
    const config = appConfigFn({
      config: {} as never,
      projectRoot: ROOT,
      staticConfigPath: null,
      packageJsonPath: path.join(ROOT, "package.json"),
    });

    expect(await apply(activityModOf(config), ACTIVITY)).toContain("setIntent(intent)");
  });
});
