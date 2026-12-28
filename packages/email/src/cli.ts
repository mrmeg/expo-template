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
import { lstatSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

import { defineEmailBrand, isDefinedBrand, type EmailBrand, type EmailBrandInput } from "./brand";
import { codeDetectionWarnings } from "./codeDetection";
import { cognitoTemplates, type CognitoTemplates } from "./cognito";
import { MAX_HTML_BYTES, utf8Length } from "./render";
import { sampleBrand } from "./sample";
import { DEFAULT_TEMPLATES, PREVIEW_VARIANTS } from "./templates/registry";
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
  preview   Write .html and .txt for every default template and its variants, the Cognito
            templates, and index.html with Copy buttons for each subject, HTML and text
  cognito   Write verification-code.html, verification-code.subject.txt, invite.html and
            invite.subject.txt, for a user pool set by Terraform or by hand

Options:
  --brand <module>  A module whose default export is an EmailBrand (default: the sample brand, Acme)
  --out <dir>       The directory to write
  -h, --help        Show this help`;

/** Writes a file, never through a link someone left in the output directory. */
function write(file: string, contents: string): void {
  if (lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${file} is a symbolic link; not writing through it`);
  writeFileSync(file, contents);
}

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

async function loadBrand(path: string | undefined, io: CliIo): Promise<EmailBrand> {
  if (path === undefined) return sampleBrand;
  const absolute = resolve(io.cwd ?? process.cwd(), path);
  const load = io.importModule ?? ((file: string) => import(pathToFileURL(file).href) as Promise<{ default?: unknown }>);
  const loaded = await load(absolute);
  // A function: a brand built on use, so importing its module never throws.
  const exported: unknown = typeof loaded.default === "function" ? await (loaded.default as () => unknown)() : loaded.default;
  if (isDefinedBrand(exported)) return exported;
  if (exported && typeof exported === "object" && "callouts" in exported) {
    throw new Error(`${path} exports an EmailBrand that did not come from defineEmailBrand; store its input, never its result`);
  }
  if (exported && typeof exported === "object" && "name" in exported && "url" in exported) {
    return defineEmailBrand(exported as EmailBrandInput);
  }
  throw new Error(`${path} has no default export that is an EmailBrand; export default defineEmailBrand({ ... })`);
}

interface Preview {
  name: string;
  subject: string;
  html: string;
  /** Absent for Cognito's templates, which have no text part. */
  text?: string;
}

/** JSON that cannot close the `<script>` it sits in. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

// The clipboard API needs a secure context; the textarea covers a preview opened over plain http.
const COPY_SCRIPT = `document.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-part]");
  if (!button) return;
  const value = PREVIEWS[button.dataset.index][button.dataset.part];
  let ok = true;
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const area = document.createElement("textarea");
    area.value = value;
    document.body.appendChild(area);
    area.select();
    ok = document.execCommand("copy");
    area.remove();
    button.focus();
  }
  document.getElementById("status").textContent = ok ? "Copied " + button.getAttribute("aria-label").replace(/^Copy /, "") : "Could not copy; open the file and copy it there";
});`;

function indexHtml(brand: EmailBrand, previews: readonly Preview[], warnings: readonly string[]): string {
  const rows = previews
    .map(({ name, subject, html, text }, index) => {
      const copy = (part: string, label: string) =>
        `<button type="button" data-index="${index}" data-part="${part}" aria-label="Copy ${label} of ${escapeHtml(name)}">Copy ${label}</button>`;
      return [
        `<li><a href="${name}.html">${escapeHtml(name)}</a>`,
        text === undefined ? "" : ` <a class="txt" href="${name}.txt">text</a>`,
        `<small>${Math.round(utf8Length(html) / 100) / 10} KB</small><br><span>${escapeHtml(subject)}</span>`,
        `<div class="copy">${copy("subject", "subject")}${copy("html", "HTML")}${text === undefined ? "" : copy("text", "text")}</div></li>`,
      ].join("");
    })
    .join("\n");
  const data = previews.map(({ subject, html, text }) => ({ subject, html, text }));
  const { light, dark } = brand.colors;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(brand.name)} email previews</title>
<style>
body{margin:0;padding:32px 16px;font:15px/1.5 ${brand.fonts.sans};background:${light.page};color:${light.heading}}
main{max-width:640px;margin:0 auto}
h1{font-size:22px;margin:0 0 4px}
p{margin:0 0 24px}
p,span,small{color:${light.muted}}
ul{list-style:none;margin:0;padding:0}
li{padding:12px 0;border-top:1px solid ${light.border}}
a{color:inherit;font-weight:600}
a.txt{font-weight:400;margin-left:8px;font-size:13px}
small{float:right}
.copy{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
button{font:inherit;font-size:13px;min-height:32px;padding:4px 12px;color:${light.heading};background:${light.card};border:1px solid ${light.insetBorder};border-radius:${brand.radius.button}px;cursor:pointer}
#status{position:sticky;top:0;min-height:24px;margin:0;background:${light.page}}
@media (prefers-color-scheme: dark){body,#status{background:${dark.page};color:${dark.heading}}p,span,small{color:${dark.muted}}li{border-color:${dark.border}}button{color:${dark.heading};background:${dark.card};border-color:${dark.insetBorder}}}
</style>
</head>
<body>
<main>
<h1>${escapeHtml(brand.name)} email previews</h1>
<p>${previews.length} previews with sample data: every template, the forms of those that have several, and Cognito's stored templates, whose placeholders Cognito fills.</p>
${warnings.map((warning) => `<p>Warning: ${escapeHtml(warning)}.</p>`).join("\n")}
<p id="status" role="status"></p>
<ul>
${rows}
</ul>
</main>
<script>const PREVIEWS = ${scriptJson(data)};
${COPY_SCRIPT}
</script>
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
    const warnings = codeDetectionWarnings(brand);
    for (const warning of warnings) io.stderr(`mrmeg-email: warning: ${warning}`);

    if (args.command === "cognito") {
      const templates = cognitoTemplates(brand);
      write(join(out, "verification-code.html"), templates.verification.html);
      write(join(out, "verification-code.subject.txt"), `${templates.verification.subject}\n`);
      write(join(out, "invite.html"), templates.invite.html);
      write(join(out, "invite.subject.txt"), `${templates.invite.subject}\n`);
      io.stdout(
        `mrmeg-email: wrote the Cognito templates for ${brand.name} to ${args.out} (verification ${templates.verification.html.length} characters, invite ${templates.invite.html.length})`,
      );
      return 0;
    }

    const rendered = [...DEFAULT_TEMPLATES, ...PREVIEW_VARIANTS].map((template) => {
      const email = template.sample(brand);
      return { name: template.name, email, bytes: utf8Length(email.html) };
    });
    let stored: CognitoTemplates | undefined;
    try {
      stored = cognitoTemplates(brand);
    } catch (error) {
      // Cognito refuses some names every other email takes (`<`, a joiner).
      const warning = `no Cognito previews: ${error instanceof Error ? error.message : String(error)}`;
      warnings.push(warning);
      io.stderr(`mrmeg-email: warning: ${warning}`);
    }
    const previews: Preview[] = [
      ...rendered.map(({ name, email }) => ({ name, subject: email.subject, html: email.html, text: email.text })),
    ];
    if (stored) {
      previews.push({ name: "cognito-verification", ...stored.verification }, { name: "cognito-invite", ...stored.invite });
      write(join(out, "cognito-verification.html"), stored.verification.html);
      write(join(out, "cognito-invite.html"), stored.invite.html);
    }
    for (const { name, email } of rendered) {
      write(join(out, `${name}.html`), email.html);
      write(join(out, `${name}.txt`), `Subject: ${email.subject}\n\n${email.text}`);
    }
    write(join(out, "index.html"), indexHtml(brand, previews, warnings));
    const largest = rendered.reduce((max, entry) => (entry.bytes > max.bytes ? entry : max));
    io.stdout(
      `mrmeg-email: wrote ${previews.length} previews of ${DEFAULT_TEMPLATES.length} templates for ${brand.name} to ${args.out} (largest HTML: ${largest.name}, ${largest.bytes} bytes of ${MAX_HTML_BYTES})`,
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
