/**
 * The UI forbidden-imports scan (`scripts/check-ui-forbidden-imports.mjs`)
 * against throwaway package roots: Reanimated passes in a `.native.` file in
 * `src` or `dist` and in the Jest setup (`jest-setup.cjs` at the top of `src`
 * or `dist`), and fails anywhere else, and the worklets runtime fails
 * everywhere, `.native.` files included.
 */
import { execFileSync } from "child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";

const root = join(__dirname, "..", "..");
const REANIMATED = "react-native-reanimated";
const WORKLETS = "react-native-worklets";

function scan(files: Record<string, string>): { status: number; output: string } {
  const packageRoot = mkdtempSync(join(tmpdir(), "ui-forbidden-imports-"));
  try {
    for (const [path, source] of Object.entries(files)) {
      mkdirSync(dirname(join(packageRoot, path)), { recursive: true });
      writeFileSync(join(packageRoot, path), source);
    }
    try {
      const stdout = execFileSync(
        "node",
        ["scripts/check-ui-forbidden-imports.mjs", "--package-root", packageRoot],
        { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      );
      return { status: 0, output: stdout };
    } catch (error) {
      const failure = error as { status?: number; stdout?: string; stderr?: string };
      return { status: failure.status ?? 1, output: `${failure.stdout ?? ""}${failure.stderr ?? ""}` };
    }
  } finally {
    rmSync(packageRoot, { recursive: true, force: true });
  }
}

const importOf = (name: string) => `import Animated from "${name}";\n`;

describe("check-ui-forbidden-imports.mjs", () => {
  it("passes Reanimated in `.native.` files, in src and dist", () => {
    const result = scan({
      "src/lib/MotionView.native.tsx": importOf(REANIMATED),
      "src/hooks/useCollapse.native.ts": importOf(REANIMATED),
      "dist/lib/MotionView.native.js": importOf(REANIMATED),
      "dist/hooks/useCollapse.native.d.ts": importOf(REANIMATED),
      "src/lib/MotionView.tsx": "export const web = true;\n",
    });

    expect(result.output).toContain("UI forbidden import scan passed");
    expect(result.status).toBe(0);
  });

  it("passes Reanimated in the Jest setup, in src and dist", () => {
    const result = scan({
      "src/jest-setup.cjs": `jest.mock("${REANIMATED}", () => ({}));\n`,
      "dist/jest-setup.cjs": `jest.mock("${REANIMATED}", () => ({}));\n`,
    });

    expect(result.output).toContain("UI forbidden import scan passed");
    expect(result.status).toBe(0);
  });

  it.each([
    ["a shared src file", "src/lib/MotionView.tsx"],
    ["a Jest setup file anywhere else", "src/lib/jest-setup.cjs"],
    ["a web src file", "src/hooks/useCollapse.web.ts"],
    ["a shared dist file", "dist/hooks/useCollapse.js"],
    ["a shared declaration", "dist/lib/MotionView.d.ts"],
    ["a file named native without the dots", "src/lib/nativeMotion.ts"],
  ])("fails Reanimated in %s", (_label, path) => {
    const result = scan({ [path]: importOf(REANIMATED) });

    expect(result.status).toBe(1);
    expect(result.output).toContain(`${path} contains ${REANIMATED} (allowed only in \`.native.\` files and the Jest setup)`);
  });

  it("fails the worklets runtime even in a `.native.` file", () => {
    const result = scan({ "src/hooks/useCollapse.native.ts": importOf(WORKLETS) });

    expect(result.status).toBe(1);
    expect(result.output).toContain(`src/hooks/useCollapse.native.ts contains ${WORKLETS}`);
  });
});
