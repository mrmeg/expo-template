#!/usr/bin/env node
/**
 * `mrmeg-email <preview|cognito>`: write a brand's emails to files.
 *
 *   mrmeg-email preview [--brand <module>] --out <dir>   every default template, .html and .txt, plus index.html
 *   mrmeg-email cognito [--brand <module>] --out <dir>   the two Cognito templates and their subjects
 *
 * `--brand` is a module whose default export is an `EmailBrand` (or the input to
 * `defineEmailBrand`, or a function that returns either); without it the sample brand, Acme, is used. The only file
 * in the package that touches the file system.
 */
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

import { defineEmailBrand, type EmailBrand, type EmailBrandInput } from "./brand";
import { cognitoTemplates } from "./cognito";
import { MAX_HTML_BYTES, utf8Length, type RenderedEmail } from "./render";
import { sampleBrand } from "./sample";
import { DEFAULT_TEMPLATES } from "./templates/registry";
import { escapeHtml } from "./validate";

export interface CliIo {
  stdout(line: string): void;
  stderr(line: string): void;
  /** Directory relative paths resolve from. Default `process.cwd()`. */
  cwd?: string;
  /** Loads the `--brand` module (tests). Default: a dynamic `import()` of its file URL. */
  importModule?(path: string): Promise<{ default?: unknown }>;
}

const USAGE = `Usage: mrmeg-email <preview|cognito> [--brand <module>] --out <dir>

Commands:
  preview   Write <template>.html and <template>.txt for every default template, and index.html
  cognito   Write verification-code.html, verification-code.subject.txt, invite.html and
            invite.subject.txt, for a user pool set by Terraform or by hand

Options:
  --brand <module>  A module whose default export is an EmailBrand (default: the sample brand, Acme)
  --out <dir>       The directory to write
  -h, --help        Show this help`;

class UsageError extends Error {}

interface ParsedArgs {
  command: "preview" | "cognito";
  brand?: string;
  out: string;
}

function parseArgs(argv: readonly string[]): ParsedArgs | "help" {
  let command: string | undefined;
  let brand: string | undefined;
  let out: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    const eq = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const flag = eq === -1 ? arg : arg.slice(0, eq);
    const value = () => {
      const next = eq === -1 ? argv[++i] : arg.slice(eq + 1);
      if (next === undefined || next === "" || next.startsWith("--")) throw new UsageError(`${flag} needs a value`);
      return next;
    };
    if (flag === "-h" || flag === "--help") return "help";
    else if (flag === "--brand") brand = value();
    else if (flag === "--out") out = value();
    else if (flag.startsWith("-")) throw new UsageError(`unknown option ${flag}`);
    else if (command === undefined) command = arg;
    else throw new UsageError(`unexpected argument ${arg}`);
  }
  if (command === undefined) throw new UsageError("missing command");
  if (command !== "preview" && command !== "cognito") throw new UsageError(`unknown command ${command}`);
  if (!out) throw new UsageError("--out is required");
  return brand === undefined ? { command, out } : { command, brand, out };
}

function isDefinedBrand(value: unknown): value is EmailBrand {
  const brand = value as EmailBrand | undefined;
  return !!brand && typeof brand === "object" && typeof brand.fonts?.sans === "string" && !!brand.colors?.light && !!brand.callouts?.light;
}

async function loadBrand(path: string | undefined, io: CliIo): Promise<EmailBrand> {
  if (path === undefined) return sampleBrand;
  const absolute = resolve(io.cwd ?? process.cwd(), path);
  const load = io.importModule ?? ((file: string) => import(pathToFileURL(file).href) as Promise<{ default?: unknown }>);
  const loaded = await load(absolute);
  // A function: a brand built on use, so importing its module never throws.
  const exported: unknown = typeof loaded.default === "function" ? await (loaded.default as () => unknown)() : loaded.default;
  if (isDefinedBrand(exported)) return exported;
  if (exported && typeof exported === "object" && "name" in exported && "url" in exported) {
    return defineEmailBrand(exported as EmailBrandInput);
  }
  throw new Error(`${path} has no default export that is an EmailBrand; export default defineEmailBrand({ ... })`);
}

function indexHtml(brand: EmailBrand, rendered: { name: string; email: RenderedEmail; bytes: number }[]): string {
  const rows = rendered
    .map(
      ({ name, email, bytes }) =>
        `<li><a href="${name}.html">${escapeHtml(name)}</a> <a class="txt" href="${name}.txt">text</a><br><span>${escapeHtml(email.subject)}</span><small>${Math.round(bytes / 100) / 10} KB</small></li>`,
    )
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(brand.name)} email previews</title>
<style>
body{margin:0;padding:32px 16px;font:15px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#FAFAFA;color:#0A0A0A}
main{max-width:640px;margin:0 auto}
h1{font-size:22px;margin:0 0 4px}
p{margin:0 0 24px;color:#525252}
ul{list-style:none;margin:0;padding:0}
li{padding:12px 0;border-top:1px solid #E5E5E5}
a{color:#0F766E;font-weight:600}
a.txt{font-weight:400;margin-left:8px;font-size:13px}
span{color:#525252}
small{float:right;color:#525252}
@media (prefers-color-scheme: dark){body{background:#0A0A0A;color:#FAFAFA}p,span,small{color:#A4A4A4}li{border-color:#262626}a{color:#5EEAD4}}
</style>
</head>
<body>
<main>
<h1>${escapeHtml(brand.name)} email previews</h1>
<p>${rendered.length} default templates rendered with sample data. Each has an HTML part and a plain-text part.</p>
<ul>
${rows}
</ul>
</main>
</body>
</html>
`;
}

/** Runs the CLI; resolves to the exit code. */
export async function runCli(argv: readonly string[], io: CliIo): Promise<number> {
  let args: ParsedArgs | "help";
  try {
    args = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      io.stderr(`mrmeg-email: ${error.message}`);
      io.stderr(USAGE);
      return 2;
    }
    throw error;
  }
  if (args === "help") {
    io.stdout(USAGE);
    return 0;
  }

  try {
    const brand = await loadBrand(args.brand, io);
    const out = resolve(io.cwd ?? process.cwd(), args.out);
    mkdirSync(out, { recursive: true });

    if (args.command === "cognito") {
      const templates = cognitoTemplates(brand);
      writeFileSync(join(out, "verification-code.html"), templates.verification.html);
      writeFileSync(join(out, "verification-code.subject.txt"), `${templates.verification.subject}\n`);
      writeFileSync(join(out, "invite.html"), templates.invite.html);
      writeFileSync(join(out, "invite.subject.txt"), `${templates.invite.subject}\n`);
      io.stdout(
        `mrmeg-email: wrote the Cognito templates for ${brand.name} to ${args.out} (verification ${templates.verification.html.length} characters, invite ${templates.invite.html.length})`,
      );
      return 0;
    }

    const rendered = DEFAULT_TEMPLATES.map((template) => {
      const email = template.sample(brand);
      return { name: template.name, email, bytes: utf8Length(email.html) };
    });
    for (const { name, email } of rendered) {
      writeFileSync(join(out, `${name}.html`), email.html);
      writeFileSync(join(out, `${name}.txt`), `Subject: ${email.subject}\n\n${email.text}`);
    }
    writeFileSync(join(out, "index.html"), indexHtml(brand, rendered));
    const largest = rendered.reduce((max, entry) => (entry.bytes > max.bytes ? entry : max));
    io.stdout(
      `mrmeg-email: wrote ${rendered.length} templates for ${brand.name} to ${args.out} (largest HTML: ${largest.name}, ${largest.bytes} bytes of ${MAX_HTML_BYTES})`,
    );
    return 0;
  } catch (error) {
    io.stderr(`mrmeg-email: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

/**
 * True when this file is the process entry (the `mrmeg-email` bin, `node
 * dist/cli.js`, or `bun src/cli.ts`). Checked by path instead of `import.meta`,
 * which the test transform does not support; `realpath` follows the `.bin` link.
 */
function isEntryPoint(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    const real = realpathSync(entry);
    return real.endsWith(`${sep}cli.js`) || real.endsWith(`${sep}cli.ts`);
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  runCli(process.argv.slice(2), {
    stdout: (line) => process.stdout.write(`${line}\n`),
    stderr: (line) => process.stderr.write(`${line}\n`),
  }).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      process.stderr.write(`mrmeg-email: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
      process.exitCode = 1;
    },
  );
}
