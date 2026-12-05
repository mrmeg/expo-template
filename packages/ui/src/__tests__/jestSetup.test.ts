/**
 * `@mrmeg/expo-ui/jest-setup`: the one file an app lists in Jest's
 * `setupFiles` to load the kit under jest-expo.
 *
 * The proof runs a separate Jest on `jestSetupConsumer/consumer.fixture.tsx`
 * with the jest-expo preset and that file in `setupFiles`, and nothing else:
 * no `test/setup.ts`, so none of the template's own mocks. The fixture
 * imports every entry and renders components that reach Reanimated, the
 * keyboard controller and the theme store's AsyncStorage.
 *
 * The only difference from an app is the repo's resolver, which adds the
 * `@mrmeg/source` condition so the package resolves to `src` here (an app
 * resolves `dist`, which this checkout has not built).
 */
import { spawnSync } from "child_process";
import fs from "fs";
import path from "path";

const repoRoot = path.join(__dirname, "..", "..", "..", "..");
const packageRoot = path.join(repoRoot, "packages", "ui");
const manifest = JSON.parse(fs.readFileSync(path.join(packageRoot, "package.json"), "utf8"));
const rootJestConfig = require(path.join(repoRoot, "jest.config.js")) as {
  transformIgnorePatterns: string[];
};

function runConsumerJest(setupFiles: string[]) {
  const config = {
    rootDir: repoRoot,
    preset: "jest-expo",
    resolver: "<rootDir>/test/resolver.js",
    setupFiles,
    roots: ["<rootDir>/packages/ui/src/__tests__/jestSetupConsumer"],
    testMatch: ["**/*.fixture.tsx"],
    transformIgnorePatterns: rootJestConfig.transformIgnorePatterns,
  };
  return spawnSync(
    process.execPath,
    [path.join(repoRoot, "node_modules", "jest", "bin", "jest.js"), "--ci", "--config", JSON.stringify(config)],
    { cwd: repoRoot, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0" } },
  );
}

describe("@mrmeg/expo-ui/jest-setup", () => {
  it("is exported, from dist to an app and from src here", () => {
    expect(manifest.exports["./jest-setup"]).toEqual({
      "@mrmeg/source": "./src/jest-setup.cjs",
      default: "./dist/jest-setup.cjs",
    });
    expect(fs.existsSync(path.join(packageRoot, "src", "jest-setup.cjs"))).toBe(true);
    expect(manifest.scripts.build).toContain("cp src/jest-setup.cjs dist/jest-setup.cjs");
  });

  it("is enough for an app's test on jest-expo to import and render the kit", () => {
    const result = runConsumerJest(["@mrmeg/expo-ui/jest-setup"]);
    const output = `${result.stdout}\n${result.stderr}`;
    expect([result.status, output]).toEqual([0, expect.stringContaining("Tests:       2 passed, 2 total")]);
  }, 180_000);

  it("is what makes it work: the same run without it fails to load the kit", () => {
    const result = runConsumerJest([]);
    const output = `${result.stdout}\n${result.stderr}`;
    expect(result.status).not.toBe(0);
    expect(output).toContain("Test suite failed to run");
  }, 180_000);
});
