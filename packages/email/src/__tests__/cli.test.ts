/**
 * @jest-environment node
 *
 * The `mrmeg-email` CLI: preview and cognito write their files; usage errors exit 2.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { runCli, type CliIo } from "../cli";
import { defineEmailBrand } from "../index";
import { DEFAULT_TEMPLATES, PREVIEW_VARIANTS } from "../templates/registry";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "mrmeg-email-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function io(extra: Partial<CliIo> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, io: { stdout: (line: string) => out.push(line), stderr: (line: string) => err.push(line), cwd: dir, ...extra } };
}

test("preview writes .html and .txt for every template, and an index", async () => {
  const { out, io: cli } = io();
  expect(await runCli(["preview", "--out", "previews"], cli)).toBe(0);
  const files = readdirSync(join(dir, "previews")).sort();
  const all = [...DEFAULT_TEMPLATES, ...PREVIEW_VARIANTS];
  const expected = all
    .flatMap((template) => [`${template.name}.html`, `${template.name}.txt`])
    .concat("index.html", "cognito-verification.html", "cognito-invite.html")
    .sort();
  expect(files).toEqual(expected);
  expect(readFileSync(join(dir, "previews", "receipt.txt"), "utf8")).toMatch(/^Subject: Your Acme receipt\n\n/);
  const index = readFileSync(join(dir, "previews", "index.html"), "utf8");
  for (const template of DEFAULT_TEMPLATES) expect(index).toContain(`href="${template.name}.html"`);
  expect(out.join("\n")).toMatch(/wrote \d+ previews of \d+ templates for Acme to previews \(largest HTML: \w+, \d+ bytes of 100000\)/);
});

test("cognito writes the two templates and their subjects", async () => {
  const { out, io: cli } = io();
  expect(await runCli(["cognito", "--out=cognito"], cli)).toBe(0);
  expect(readdirSync(join(dir, "cognito")).sort()).toEqual(["invite.html", "invite.subject.txt", "verification-code.html", "verification-code.subject.txt"]);
  expect(readFileSync(join(dir, "cognito", "verification-code.html"), "utf8")).toContain("{####}");
  expect(readFileSync(join(dir, "cognito", "invite.subject.txt"), "utf8")).toBe("Your Acme account\n");
  expect(out.join("\n")).toMatch(/wrote the Cognito templates for Acme/);
});

test("--brand loads a module's default export, defined or not", async () => {
  const defined = defineEmailBrand({ name: "Birch", url: "https://birch.example.com" });
  const first = io({ importModule: async () => ({ default: defined }) });
  expect(await runCli(["cognito", "--brand", "brand.ts", "--out", "a"], first.io)).toBe(0);
  expect(readFileSync(join(dir, "a", "verification-code.subject.txt"), "utf8")).toBe("Your Birch verification code\n");

  const second = io({ importModule: async () => ({ default: { name: "Cedar", url: "https://cedar.example.com" } }) });
  expect(await runCli(["cognito", "--brand", "brand.ts", "--out", "b"], second.io)).toBe(0);
  expect(readFileSync(join(dir, "b", "invite.subject.txt"), "utf8")).toBe("Your Cedar account\n");

  const lazy = io({ importModule: async () => ({ default: () => defined }) });
  expect(await runCli(["cognito", "--brand", "brand.ts", "--out", "d"], lazy.io)).toBe(0);
  expect(readFileSync(join(dir, "d", "invite.subject.txt"), "utf8")).toBe("Your Birch account\n");

  const third = io({ importModule: async () => ({ default: undefined }) });
  expect(await runCli(["preview", "--brand", "brand.ts", "--out", "c"], third.io)).toBe(1);
  expect(third.err.join("\n")).toMatch(/brand\.ts has no default export that is an EmailBrand/);
});

test("a brand that fails validation exits 1 with the reason", async () => {
  const { err, io: cli } = io({ importModule: async () => ({ default: { name: "Acme", url: "http://localhost:3000" } }) });
  expect(await runCli(["preview", "--brand", "brand.ts", "--out", "x"], cli)).toBe(1);
  expect(err.join("\n")).toMatch(/defineEmailBrand: url points at localhost/);
});

test.each([
  [[], /missing command/],
  [["preview"], /--out is required/],
  [["send", "--out", "x"], /unknown command send/],
  [["preview", "--out"], /--out needs a value/],
  [["preview", "--out", "x", "--force"], /unknown option --force/],
])("usage error %j exits 2", async (argv, message) => {
  const { err, io: cli } = io();
  expect(await runCli(argv, cli)).toBe(2);
  expect(err[0]).toMatch(message);
  expect(err.join("\n")).toContain("Usage: mrmeg-email");
});

test("--help prints the usage", async () => {
  const { out, io: cli } = io();
  expect(await runCli(["--help"], cli)).toBe(0);
  expect(out.join("\n")).toContain("Usage: mrmeg-email <preview|cognito>");
});
