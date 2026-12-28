#!/usr/bin/env bun
/**
 * Build the `Email…` cards of the Claude design system "@mrmeg/expo-ui ·
 * System" from `@mrmeg/email`: one per default template, each the real HTML the
 * package renders for its sample brand, Acme.
 *
 *   <out>/project/components/<Email…>/preview.html   the card
 *   <out>/project/components/<Email…>/README.md      its notes, and the text part
 *
 * It publishes nothing and never contacts the artifact. With `--live`, a folder
 * the artifact's files were read back into, it also says which files differ
 * from what is published. docs/design-system-sync.md has the whole procedure.
 *
 * Usage:
 *   bun run design-system:email -- --out <dir> [--live <dir>]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

import type { RenderedEmail } from "../../packages/email/src/render";
import { sampleBrand } from "../../packages/email/src/sample";
import { DEFAULT_TEMPLATES } from "../../packages/email/src/templates/registry";
import { escapeHtml } from "../../packages/email/src/validate";
import { EMAIL_CARDS, type EmailCard } from "./emailCards";

/** Scripts, frames and anything else a card may not bring into the page that shows it. */
const FORBIDDEN = /<(script|iframe|object|embed|link|base)\b/i;

const DARK_BLOCK = /@media \(prefers-color-scheme: dark\) \{\n([\s\S]*?)\n\}/g;

/**
 * The email's dark rules follow the reader's system. In a card they follow the
 * page's own light and dark switch, so each selector moves under its theme.
 */
export function followPageTheme(css: string): string {
  let blocks = 0;
  const themed = css.replace(DARK_BLOCK, (_match, rules: string) => {
    blocks += 1;
    return rules
      .split("\n")
      .map((line) => {
        const at = line.indexOf("{");
        const selectors = line.slice(0, at).split(",");
        return `${selectors.map((selector) => `html[data-theme^="dark"] ${selector.trim()}`).join(",")}${line.slice(at)}`;
      })
      .join("\n");
  });
  if (blocks === 0) throw new Error("the email has no prefers-color-scheme: dark block to move to the page's theme");
  if (themed.includes("prefers-color-scheme")) throw new Error("a prefers-color-scheme rule is written in a form this does not read");
  return themed;
}

/** One email as a card: its styles and its body, without the document around them. */
export function emailCard({ html, subject }: Pick<RenderedEmail, "html" | "subject">): string {
  const css = [...html.matchAll(/<style>\n([\s\S]*?)<\/style>/g)]
    .map((match) => match[1] as string)
    // Outlook's copy of the dark layer: a card is never shown there.
    .filter((block) => !block.startsWith("[data-og"))
    .join("");
  const body = /<body([^>]*)>([\s\S]*)<\/body>/.exec(html);
  const style = body && /style="([^"]*)"/.exec(body[1] as string)?.[1];
  if (!body || !style || !(body[1] as string).includes("class=\"em-body\"")) throw new Error("the email's <body> is not the one this reads");
  const inner = body[2] as string;
  if (FORBIDDEN.test(inner)) throw new Error("the email's body holds a tag a card may not");
  return [
    `<!-- @dsCard group="Email" height=640 width=640 subtitle="${escapeHtml(subject)}" -->`,
    "<style>html,body{margin:0;padding:0}</style>",
    `<style>\n${followPageTheme(css)}</style>`,
    `<div class="em-body" style="${style}">${inner}</div>`,
    "",
  ].join("\n");
}

/** The card's README: when to use the template, what the app supplies, and the text part. */
export function emailReadme(template: string, card: EmailCard, { subject, text }: Pick<RenderedEmail, "subject" | "text">): string {
  return `# ${card.component}

${card.summary}

Template \`${template}\` in \`@mrmeg/email\`. The preview is the real HTML the package renders for the sample brand, Acme; an app's own name, colours and logo replace Acme's. It follows this page's light and dark switch the way a mail app follows the reader's.

**Subject:** ${subject}

**The app supplies:** ${card.supplies}

${card.notes.map((note) => `- ${note}`).join("\n")}

## Use

\`\`\`ts
import { ${template} } from "@mrmeg/email";

const email = ${template}(brand, data); // { subject, html, text, from, replyTo, headers }
\`\`\`

## The text part

Every email carries the same content as plain text:

\`\`\`text
Subject: ${subject}

${text.trim()}
\`\`\`
`;
}

/** Every file of the email section, by its path under `project/`. */
export function emailFiles(): Map<string, string> {
  const files = new Map<string, string>();
  const names = DEFAULT_TEMPLATES.map((template) => template.name);
  const missing = names.filter((name) => !(name in EMAIL_CARDS));
  const gone = Object.keys(EMAIL_CARDS).filter((name) => !names.includes(name));
  if (missing.length > 0) throw new Error(`no notes in emailCards.ts for ${missing.join(", ")}`);
  if (gone.length > 0) throw new Error(`emailCards.ts has notes for ${gone.join(", ")}, which @mrmeg/email no longer has`);
  for (const template of DEFAULT_TEMPLATES) {
    const card = EMAIL_CARDS[template.name] as EmailCard;
    const email = template.sample(sampleBrand);
    try {
      files.set(`components/${card.component}/preview.html`, emailCard(email));
    } catch (error) {
      throw new Error(`${template.name}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
    files.set(`components/${card.component}/README.md`, emailReadme(template.name, card, email));
  }
  return files;
}

const USAGE = `Usage:
  bun run design-system:email -- --out <dir> [--live <dir>]

Builds the Email cards of the Claude design system from @mrmeg/email into
<dir>/project/components/. Publishes nothing.

Options:
  --out <dir>    Where to write. Required
  --live <dir>   A folder holding the artifact's files as read back from it.
                 Says which cards and READMEs differ from it
  -h, --help     Usage info

The whole sync: docs/design-system-sync.md`;

function main(): number {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: { out: { type: "string" }, live: { type: "string" }, help: { type: "boolean", short: "h" } },
  });
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (!values.out) throw new Error(`--out is required\n\n${USAGE}`);
  const out = resolve(values.out);
  const live = values.live === undefined ? undefined : resolve(values.live);
  if (live && !existsSync(join(live, "project"))) throw new Error(`--live ${values.live} has no project/ folder`);
  if (live === out) throw new Error("--out and --live are the same folder; the build would overwrite the read-back");

  const files = emailFiles();
  for (const [file, content] of files) {
    mkdirSync(dirname(join(out, "project", file)), { recursive: true });
    writeFileSync(join(out, "project", file), content);
  }
  console.log(`design-system:email: ${files.size / 2} cards written under ${join(values.out, "project", "components")}`);
  if (!live) return 0;

  const changed = [...files].flatMap(([file, content]) => {
    const published = join(live, "project", file);
    if (!existsSync(published)) return [`  ${file}  not published`];
    return readFileSync(published, "utf8") === content ? [] : [`  ${file}  differs`];
  });
  console.log(changed.length === 0 ? `every file is identical to ${values.live}` : `against ${values.live}:\n${changed.join("\n")}`);
  return 0;
}

if (process.argv[1]?.endsWith("design-system/email.ts")) {
  try {
    process.exitCode = main();
  } catch (error) {
    console.error(`design-system:email: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
