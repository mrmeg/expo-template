/**
 * This repo is public and gets copied, so tracked files hold placeholders, never
 * values from a real account or machine. Real ones belong in files git ignores:
 * `.env`, and `workers/media/wrangler.jsonc` (copied from `wrangler.example.jsonc`).
 */
import { execFileSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { join } from "path";

const root = join(__dirname, "..");

const RULES: { name: string; pattern: RegExp; placeholder?: RegExp }[] = [
  {
    name: "Cloudflare account id in an R2 endpoint",
    pattern: /\b[0-9a-f]{32}(?=\.(?:[a-z]+\.)?r2\.cloudflarestorage\.com)/g,
    placeholder: /^0+$/,
  },
  {
    name: "Cloudflare resource id",
    pattern: /"(?:id|preview_id|account_id|database_id)":\s*"[0-9a-f]{32}"/g,
    placeholder: /"0+"$/,
  },
  {
    name: "Cognito user pool id",
    pattern: /\b[a-z]{2}-[a-z]+-\d_[A-Za-z0-9]{9}\b/g,
    placeholder: /_TestPool\d$/,
  },
  { name: "home folder path", pattern: /\/(?:Users|home)\/[a-z][\w.-]*\/(?:Desktop|Developer|Development|Documents|Downloads)\b/g },
];

const PRIVATE_FILES = /(^|\/)(\.env(\.local)?|\.dev\.vars|wrangler\.jsonc|\.DS_Store)$|^\.(argent|secrets|playwright-mcp)\//;

function findAccountValues(text: string): string[] {
  return RULES.flatMap(({ name, pattern, placeholder }) =>
    Array.from(text.matchAll(pattern), (match) => match[0])
      .filter((value) => !placeholder?.test(value))
      .map((value) => `${name}: ${value}`),
  );
}

/** Tracked files, or none in a copy without git history. */
function trackedFiles(): string[] {
  if (!existsSync(join(root, ".git"))) return [];
  return execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
    .split("\0")
    .filter((file) => file && existsSync(join(root, file)));
}

describe("account values in tracked files", () => {
  it("recognizes real-looking values and lets placeholders through", () => {
    const hex = "0123456789abcdef".repeat(2);
    const pool = ["us-east-1", "Ab3dEf6hI"].join("_");
    expect(findAccountValues(`https://${hex}.r2.cloudflarestorage.com`)).toHaveLength(1);
    expect(findAccountValues(`https://${hex}.eu.r2.cloudflarestorage.com`)).toHaveLength(1);
    expect(findAccountValues(`"id": "${hex}"`)).toHaveLength(1);
    expect(findAccountValues(pool)).toHaveLength(1);
    expect(findAccountValues(["", "Users", "ada", "Documents", "app"].join("/"))).toHaveLength(1);

    const zeros = "0".repeat(32);
    expect(findAccountValues(`https://${zeros}.r2.cloudflarestorage.com "id": "${zeros}" us-east-1_TestPool1 us-east-1_abc`)).toEqual([]);
  });

  it("finds none", () => {
    const found = trackedFiles().flatMap((file) => {
      const text = readFileSync(join(root, file), "utf8");
      return text.includes("\0") ? [] : findAccountValues(text).map((hit) => `${file}: ${hit}`);
    });
    expect(found).toEqual([]);
  });

  it("tracks no file meant to stay local", () => {
    expect(trackedFiles().filter((file) => PRIVATE_FILES.test(file))).toEqual([]);
  });
});
