import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import identity from "../app.identity.js";
import { renderDocForBundle } from "./lib/uiComponentDocs.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fullOutputPath = join(root, "llms-full.txt");
const examplesOutputPath = join(root, "llms-examples.txt");
const repoUrl = identity.TEMPLATE_REPOSITORY_URL;
const rawBase = `${repoUrl.replace("//github.com/", "//raw.githubusercontent.com/")}/main`;

const sources = [
  {
    path: "docs/template-modernization-guide.md",
    title: "Template Modernization Guide",
    summary:
      "repo map, component selection, screen templates, feature patterns, migration order, anti-patterns",
  },
  {
    path: "docs/brand.md",
    title: "Brand System",
    summary:
      "positioning, semantic palette with contrast floors, type pairing, radii/elevation/8-pt rhythm, the mark's construction and SVG masters, what a fork replaces",
  },
  {
    path: "docs/migration-guide.md",
    title: "External App Migration Guide",
    summary:
      "self-contained guide for migrating an existing Expo app to this template's baseline: tier self-assessment, server output config, loaders, ui package, screen templates, verification gates",
  },
  {
    path: "docs/upgrading.md",
    title: "Upgrading An App's Packages",
    summary:
      "the steps to take the current @mrmeg/expo-ui and @mrmeg/expo-metro in an app that has them, what can break, what to check, what each older version changed",
  },
  {
    path: "packages/ui/LLM_USAGE.md",
    title: "@mrmeg/expo-ui Usage",
    summary:
      "import paths, required app setup, theme rules, screen layout, component use-case index",
  },
  {
    // One doc per component family, written by `bun run docs:ui` (which runs
    // before this script in `bun run gen`). `index.md` is left out: it lists
    // the same families the usage section's index table already does.
    dir: "packages/ui/docs/components",
    exclude: ["index.md"],
    title: "@mrmeg/expo-ui Component Docs",
    summary:
      "one doc per component family: rules, gotchas, and minimal examples (each with its exported names, use-for and instead-of lines)",
  },
  {
    path: "packages/media/LLM_USAGE.md",
    title: "@mrmeg/expo-media Usage",
    summary:
      "import paths, required app setup, media contracts, client hooks, server handlers, processing presets",
  },
  {
    path: "packages/purchases/LLM_USAGE.md",
    title: "@mrmeg/expo-purchases Usage",
    summary:
      "import paths, RevenueCat client and provider setup, entitlement resolution, gating, pure webhook and ledger helpers, identifier contract",
  },
  {
    path: "packages/analytics/LLM_USAGE.md",
    title: "@mrmeg/expo-analytics Usage",
    summary:
      "import paths, server setup and mounting, web and native trackers, identity and admin rules, revenue rows, reports and query API",
  },
  {
    path: "packages/ops/LLM_USAGE.md",
    title: "@mrmeg/ops Usage",
    summary:
      "import paths, setup in six steps, the rules for definitions and handlers: no server imports in definitions, no nested calls, refusals, ISO dates, exact outputs",
  },
  {
    path: "packages/email/LLM_USAGE.md",
    title: "@mrmeg/email Usage",
    summary:
      "imports, setup in four steps, the rules: blocks not hand-written HTML, https links only, bulk mail needs unsubscribe and an address, email words, contact forms",
  },

  {
    path: "packages/platform/LLM_USAGE.md",
    title: "@mrmeg/expo-platform Usage",
    summary: "push registration, notification kinds, server delivery, app links, calendar export and iOS scene support",
  },
  {
    path: "packages/lint/README.md",
    title: "@mrmeg/eslint-plugin-expo-ui",
    summary:
      "design-system ESLint rules, CLI, settings, style contracts, adopting the plugin in another project, troubleshooting",
  },
  {
    path: "packages/metro/README.md",
    title: "@mrmeg/expo-metro",
    summary:
      "withBundleOptimizations: tree-shaking env flags, zod locale stub, composing with Sentry and Reanimated wrappers, opting out, the expo-export-check command",
  },
  {
    path: "docs/server-guide.md",
    title: "Expo Server Guide",
    summary:
      "server output config, API routes, data loaders, middleware, server entries, replication checklist",
  },
];

// Directories walked (recursively, skipping tests) into the examples index.
const exampleDirs = [
  {
    dir: "app/(main)/(demos)",
    title: "Demo Routes",
    note: "Working in-app examples for every component and screen template; the best reference for real composition.",
  },
  {
    dir: "client/templates",
    title: "Screen Templates",
    note: "Self-contained template folders: Screen.tsx is the reusable, props-driven component (pass data/callbacks from a feature folder; no domain logic), demo.tsx is a worked example with sample data, meta.ts is registry metadata.",
  },
  {
    dir: "packages/ui/src/components",
    title: "UI Component Source",
    note: "Source of every @mrmeg/expo-ui component. Consumers import from the npm package, not these paths.",
  },
  {
    dir: "client/lib/form",
    title: "Form Wrappers",
    note: "react-hook-form + zod wrappers used by form screens and demos.",
  },
];

// Individual files for the server stack section of the examples index.
const serverFiles = [
  "app.config.ts",
  "server.bun.ts",
  "server/http/createHandler.ts",
  "server/rateLimits.js",
  "app/+middleware.ts",
  "app/+html.tsx",
  "app/+not-found.tsx",
  "client/features/app/SsrStyleFlush.tsx",
  "client/features/app/ssrViewportMetrics.ts",
  "shared/ssrViewport.ts",
  "__tests__/ssrHydration.guardrail.test.ts",
  "client/features/server-alpha/loader.ts",
  "client/features/server-alpha/ServerAlphaDemoScreen.tsx",
  "client/features/server-alpha/ServerAlphaExampleScreen.tsx",
  "app/api/template/status+api.ts",
  "app/api/template/examples+api.ts",
  "app/api/template/echo+api.ts",
  "server/api/shared/cors.ts",
  "server/api/shared/errors.ts",
  "server/api/shared/auth.ts",
  "client/showcase/registry.ts",
];

const codeExtensions = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs"]);

/** Markdown files of a source `dir`, minus `exclude`, in the same case-insensitive order as `docs:ui`. */
async function listSourceFiles({ dir, exclude = [] }) {
  const names = (await readdir(join(root, dir))).filter((name) => name.endsWith(".md") && !exclude.includes(name));
  return names
    .sort((a, b) => {
      const x = a.toLowerCase();
      const y = b.toLowerCase();
      return x !== y ? (x < y ? -1 : 1) : a < b ? -1 : a > b ? 1 : 0;
    })
    .map((name) => `${dir}/${name}`);
}

function rawUrl(path) {
  return `${rawBase}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

async function listCodeFiles(relativeDir) {
  const entries = await readdir(join(root, relativeDir), { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const relativePath = `${relativeDir}/${entry.name}`;
      if (entry.isDirectory()) {
        return entry.name === "__tests__" ? [] : listCodeFiles(relativePath);
      }
      return codeExtensions.has(entry.name.slice(entry.name.lastIndexOf("."))) ? [relativePath] : [];
    })
  );
  return files.flat().sort();
}

async function buildExamples() {
  const sections = await Promise.all(
    exampleDirs.map(async ({ dir, title, note }) => {
      const files = await listCodeFiles(dir);
      const lines = files.map((file) => `- ${file}: ${rawUrl(file)}`);
      return `## ${title} (\`${dir}/\`)\n\n${note}\n\n${lines.join("\n")}`;
    })
  );

  const serverLines = serverFiles.map((file) => `- ${file}: ${rawUrl(file)}`);
  sections.push(
    `## Server Stack\n\nKey files for replicating server output, API routes, loaders, and middleware. Read \`docs/server-guide.md\` first.\n\n${serverLines.join("\n")}`
  );

  return `# Expo Template — Examples Index

<!-- GENERATED FILE - do not edit. Rebuild with \`bun run docs:llms\`. -->

Fetchable raw URLs for this template's example and source files
(${repoUrl}). Fetch a demo route to see components composed in a real screen,
then the matching screen template or component source for implementation
detail. Screen templates live in self-contained folders under
\`client/templates/<name>/\` (\`Screen.tsx\` + \`demo.tsx\` + \`meta.ts\`); the
\`app/(main)/(demos)/screen-<name>.tsx\` route re-exports the demo.

${sections.join("\n\n")}
`;
}

function buildPreamble(allSections) {
  const sectionList = allSections
    .map((source, index) => `${index + 1}. ${source.title} — ${source.summary}`)
    .join("\n");

  return `# Expo Template — LLM Reference Bundle

<!-- GENERATED FILE - do not edit. Rebuild with \`bun run docs:llms\`. -->
<!-- Link index version: ${rawBase}/llms.txt -->

This file concatenates every LLM-facing doc from ${repoUrl} so one fetch
teaches an agent to apply the template's components and best practices in
another project.

Two ways to consume this repo:

1. Published packages: run \`bun add @mrmeg/expo-ui\` (and optionally
   \`@mrmeg/expo-media\`), then follow the "@mrmeg/expo-ui Usage" and
   "@mrmeg/expo-media Usage" sections below. Each ships in its npm tarball as
   \`LLM_USAGE.md\`, with the full contract in \`llms-full.md\`;
   \`@mrmeg/expo-ui\` also ships one doc per component under \`docs/components/\`.
2. Pattern reference: follow the "Template Modernization Guide" and "Expo
   Server Guide" sections below; fetch concrete example files through the
   "Examples Index" section, or clone ${repoUrl}.git for bulk access.

Sections, in order:

${sectionList}`;
}

async function build() {
  const examplesContent = await buildExamples();

  const allSections = [
    ...sources,
    {
      path: "llms-examples.txt",
      title: "Examples Index",
      summary:
        "fetchable raw URLs for demo routes, screen templates, component source, form wrappers, server stack",
      content: examplesContent,
    },
  ];

  const bodies = (
    await Promise.all(
      allSections.map(async (section) => {
        // A `dir` source is one numbered section made of one body per file.
        const files = section.dir ? await listSourceFiles(section) : [section.path];
        return Promise.all(
          files.map(async (path) => {
            const text = section.content ?? (await readFile(join(root, path), "utf8"));
            const body = (section.dir ? renderDocForBundle(text, path) : text).trim();
            return ["---", "", `<!-- Source: ${path} -->`, `<!-- Raw: ${rawUrl(path)} -->`, "", body].join(
              "\n"
            );
          })
        );
      })
    )
  ).flat();

  return {
    examplesContent,
    fullContent: `${[buildPreamble(allSections), ...bodies].join("\n\n")}\n`,
  };
}

const checkMode = process.argv.includes("--check");
const { examplesContent, fullContent } = await build();
const outputs = [
  { path: examplesOutputPath, name: "llms-examples.txt", content: examplesContent },
  { path: fullOutputPath, name: "llms-full.txt", content: fullContent },
];

if (checkMode) {
  const stale = [];
  for (const output of outputs) {
    let existing = null;
    try {
      existing = await readFile(output.path, "utf8");
    } catch {
      // Missing output file counts as stale.
    }
    if (existing !== output.content) {
      stale.push(output.name);
    }
  }

  if (stale.length > 0) {
    console.error(
      `${stale.join(" and ")} ${stale.length > 1 ? "are" : "is"} stale. Run \`bun run docs:llms\` and commit the result.`
    );
    process.exit(1);
  }

  console.log("llms-examples.txt and llms-full.txt are up to date.");
} else {
  for (const output of outputs) {
    await writeFile(output.path, output.content);
  }
  console.log(
    `Wrote llms-examples.txt and llms-full.txt from ${sources.length} source docs and ${exampleDirs.length + 1} example sections.`
  );
}
