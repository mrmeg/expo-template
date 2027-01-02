/**
 * @jest-environment node
 *
 * `@mrmeg/ops/eslint`: one RuleTester suite per rule, with a file in every
 * layer (`core/`, `client/logic/`, `client/`, `app/`, `app/api/`, `server/`
 * and a neutral `shared/`). The files are virtual: paths under a fixture root
 * inside the working directory, never written to disk.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import * as tsParser from "@typescript-eslint/parser";
import { Linter, RuleTester, type Rule } from "eslint";

import { opsLint, plugin } from "../src/eslint/index";

const ROOT = join(process.cwd(), "ops-lint-fixture");
const at = (path: string) => join(ROOT, path);
const options = [{ root: ROOT }];
const rule = (name: string) => plugin.rules![name] as Rule.RuleModule;

const tester = new RuleTester({ languageOptions: { parser: tsParser, ecmaVersion: 2022, sourceType: "module" } });

/** A case in the fixture root, for the layer rules (which take the root as an option). */
const inFile = (path: string, code: string) => ({ code, filename: at(path), options });
/** A case for the rules that take no options. */
const plainFile = (path: string, code: string) => ({ code, filename: at(path) });

describe("ops/core-imports", () => {
  const file = "core/events/operations.ts";
  const outside = (source: string) =>
    `\`${source}\` is outside what core/ may import. core/ holds operation definitions and pure rules, and imports only zod, \`@mrmeg/ops\` and files inside core/, so the app, the server and other apps can all load it. Move what this needs into core/, or move this code out of core/ (handlers to server/, views to client/).`;

  tester.run("core-imports", rule("core-imports"), {
    valid: [
      inFile(file, 'import * as z from "zod";'),
      inFile(file, 'import { z } from "zod/v4";'),
      inFile(file, 'import { defineOperation } from "@mrmeg/ops";'),
      inFile(file, 'import { money } from "./money";'),
      inFile(file, 'import { slots } from "../calendar/slots";'),
      inFile(file, 'export * from "./money";'),
      // A package of definitions the app names, by its exact entry.
      { ...inFile(file, 'import { defineNotification } from "@mrmeg/expo-platform/push";'), options: [{ root: ROOT, corePackages: ["@mrmeg/expo-platform/push"] }] },
      // Other layers are other rules' business.
      inFile("server/events/handlers.ts", 'import { db } from "../db"; import { implement } from "@mrmeg/ops/server";'),
      inFile("client/logic/events.ts", 'import { createOpsClient } from "@mrmeg/ops/client";'),
      inFile("shared/dates.ts", 'import { format } from "date-fns";'),
      // The default root is ESLint's working directory.
      { code: 'import * as z from "zod";', filename: join(process.cwd(), "core/x.ts") },
    ],
    invalid: [
      { ...inFile(file, 'import { db } from "../../server/db";'), errors: [{ message: outside("../../server/db") }] },
      { ...inFile(file, 'import type { Tx } from "../../server/db";'), errors: [{ messageId: "outside" }] },
      { ...inFile(file, 'import { format } from "date-fns";'), errors: [{ messageId: "outside" }] },
      {
        ...inFile(file, 'import { push } from "@mrmeg/expo-platform/push/server";'),
        options: [{ root: ROOT, corePackages: ["@mrmeg/expo-platform/push"] }],
        errors: [{ messageId: "outside" }],
      },
      { ...inFile(file, 'import { Button } from "../../client/ui";'), errors: [{ messageId: "outside" }] },
      { ...inFile(file, 'import { x } from "../../core-extras/x";'), errors: [{ messageId: "outside" }] },
      { ...inFile(file, 'export { db } from "../../server/db";'), errors: [{ messageId: "outside" }] },
      { ...inFile(file, 'export * from "../../client/x";'), errors: [{ messageId: "outside" }] },
      { ...inFile(file, 'const db = await import("../../server/db");'), errors: [{ messageId: "outside" }] },
      { ...inFile(file, 'const db = require("../../server/db");'), errors: [{ messageId: "outside" }] },
      { ...inFile(file, 'import pg = require("pg");'), errors: [{ messageId: "outside" }] },
      { ...inFile(file, 'type Db = typeof import("../../server/db");'), errors: [{ messageId: "outside" }] },
      { ...inFile(file, 'import { x } from "../../../elsewhere/x";'), errors: [{ messageId: "outside" }] },
      {
        ...inFile(file, 'import { implement } from "@mrmeg/ops/server";'),
        errors: [
          {
            message:
              "core/ may import the `@mrmeg/ops` root entry only, and `@mrmeg/ops/server` is not portable. Bind handlers (`@mrmeg/ops/server`) in server/ and call operations (`@mrmeg/ops/client`) from client/logic/ or client/.",
          },
        ],
      },
      { ...inFile(file, 'import { createOpsClient } from "@mrmeg/ops/client";'), errors: [{ messageId: "opsEntry" }] },
      {
        ...inFile(file, 'import { money } from "@/core/money";'),
        errors: [
          {
            message:
              "Import `@/core/money` by a relative path: core/ is also loaded outside this app (by path, as a package), where the `@/` alias means nothing.",
          },
        ],
      },
      // The default root is ESLint's working directory.
      { code: 'import { db } from "../server/db";', filename: join(process.cwd(), "core/x.ts"), errors: [{ messageId: "outside" }] },
      // Folder names are options.
      {
        code: 'import { db } from "../server/db";',
        filename: at("domain/events.ts"),
        options: [{ root: ROOT, core: "domain" }],
        errors: [{ message: outside("../server/db").replace(/core\//g, "domain/") }],
      },
    ],
  });
});

describe("ops/client-logic-imports", () => {
  const file = "client/logic/tasks/draft.ts";
  tester.run("client-logic-imports", rule("client-logic-imports"), {
    valid: [
      inFile(file, 'import { createTask } from "../../../core/tasks/operations";'),
      inFile(file, 'import { createTask } from "@/core/tasks/operations";'),
      inFile(file, 'import { createOpsClient, OpError } from "@mrmeg/ops/client";'),
      inFile(file, 'import * as z from "zod";'),
      inFile(file, 'import { sortTasks } from "./sort";'),
      // Views and bindings may use the frameworks.
      inFile("client/features/tasks/TasksScreen.tsx", 'import { useState } from "react"; import { useQuery } from "@tanstack/react-query";'),
      inFile("app/(main)/tasks.tsx", 'import { View } from "react-native";'),
      inFile("core/tasks/rules.ts", 'import { useState } from "react";'),
    ],
    invalid: [
      {
        ...inFile(file, 'import { useState } from "react";'),
        errors: [
          {
            message:
              "client/logic/ holds framework-free modules that run in a plain test, so it may not import `react`. Keep this module pure (it may import core/ and `@mrmeg/ops/client`) and move the part that needs `react` into a hook or a view in client/.",
          },
        ],
      },
      ...[
        'import type { ReactNode } from "react";',
        'import { jsx } from "react/jsx-runtime";',
        'import { createRoot } from "react-dom/client";',
        'import { Platform } from "react-native";',
        'import { useEvent } from "expo";',
        'import Constants from "expo-constants";',
        'import { router } from "expo-router";',
        'import { Ionicons } from "@expo/vector-icons";',
        'import { useQuery } from "@tanstack/react-query";',
        'import { Button } from "@mrmeg/expo-ui/components";',
        'const RN = require("react-native");',
      ].map((code) => ({ ...inFile(file, code), errors: [{ messageId: "framework" }] })),
    ],
  });
});

describe("ops/no-server-in-client", () => {
  const screen = "client/features/tasks/TasksScreen.tsx";
  tester.run("no-server-in-client", rule("no-server-in-client"), {
    valid: [
      inFile(screen, 'import type { TemplateServerCatalog } from "@/server/api/template/examples";'),
      inFile(screen, 'import { type Catalog, type Status } from "../../../server/catalog";'),
      inFile(screen, 'export type { Catalog } from "@/server/catalog";'),
      inFile(screen, 'type Db = typeof import("@/server/db");'),
      inFile(screen, 'import { getTask } from "@/core/tasks/operations";'),
      inFile(screen, 'import { thing } from "@/serverless/thing";'),
      // API routes and the route middleware run on the server.
      inFile("app/api/ops/[...op]+api.ts", 'import { handler } from "@/server/ops/runtime";'),
      inFile("app/+middleware.ts", 'import { applyCorsHeaders } from "@/server/api/shared/cors";'),
      // An API route outside app/api/ runs on the server too.
      inFile("app/.well-known/[...file]+api.ts", 'import { handle } from "@/server/links/wellKnown";'),
      inFile("server/ops/runtime.ts", 'import { db } from "../db/client";'),
      inFile("core/tasks/operations.ts", 'import { db } from "../../server/db";'),
      inFile("shared/media.ts", 'import { bucket } from "../server/media";'),
      // A web loader module runs on the server only: named loader.ts or *.loader.ts by default.
      inFile("client/features/tasks/loader.ts", 'export const load = async () => (await import("@/server/ops/loader")).loadOperation;'),
      inFile("client/features/server-alpha/catalog.loader.ts", 'import { getCatalog } from "@/server/api/template/examples";'),
      inFile("app/(main)/(demos)/loader.ts", 'import { runtime } from "../../../server/ops/runtime";'),
      // loaderFiles renames them.
      {
        code: 'import { runtime } from "@/server/ops/runtime";',
        filename: at("client/features/tasks/tasksData.ts"),
        options: [{ root: ROOT, loaderFiles: ["tasksData.ts"] }],
      },
      { code: 'import { runtime } from "@/server/ops/runtime";', filename: at("client/data.server-load.ts"), options: [{ root: ROOT, loaderFiles: ["*.server-load.ts"] }] },
    ],
    invalid: [
      // Only a matching file name is a loader: these import server code from the app bundle.
      ...[
        "client/features/tasks/loaders.ts",
        "client/features/tasks/useLoader.ts",
        "client/features/tasks/loader.tsx",
        "client/features/tasks/.loader.ts",
        "app/(main)/(demos)/tasks.tsx",
      ].map((path) => ({ ...inFile(path, 'const s = await import("@/server/ops/loader");'), errors: [{ messageId: "serverValue" }] })),
      {
        // Naming other loader files replaces the defaults.
        code: 'import { runtime } from "@/server/ops/runtime";',
        filename: at("client/features/tasks/loader.ts"),
        options: [{ root: ROOT, loaderFiles: ["*.data.ts"] }],
        errors: [{ messageId: "serverValue" }],
      },
      {
        ...inFile(screen, 'import { db } from "@/server/db/client";'),
        errors: [
          {
            message:
              "`@/server/db/client` is server code, and client/ is bundled into the app, so a value import would ship it there. Call it through its operation (`ops.call(definition, input)`), import only its types (`import type`), or move what both sides need into core/.",
          },
        ],
      },
      {
        ...inFile("app/(main)/(demos)/tasks.tsx", 'import { runtime } from "../../../server/ops/runtime";'),
        errors: [
          {
            message:
              "`../../../server/ops/runtime` is server code, and app/ is bundled into the app, so a value import would ship it there. Call it through its operation (`ops.call(definition, input)`), import only its types (`import type`), or move what both sides need into core/.",
          },
        ],
      },
      { ...inFile("app/_layout.tsx", 'import "@/server/boot";'), errors: [{ messageId: "serverValue" }] },
      { ...inFile("client/logic/tasks/draft.ts", 'import { limits } from "../../../server/limits";'), errors: [{ messageId: "serverValue" }] },
      { ...inFile(screen, 'import { type Catalog, catalog } from "@/server/catalog";'), errors: [{ messageId: "serverValue" }] },
      { ...inFile(screen, 'export { db } from "@/server/db";'), errors: [{ messageId: "serverValue" }] },
      { ...inFile(screen, 'const server = await import("@/server/db");'), errors: [{ messageId: "serverValue" }] },
      { ...inFile(screen, 'const server = require("../../../server/db");'), errors: [{ messageId: "serverValue" }] },
    ],
  });
});

describe("ops/no-client-in-server", () => {
  const handlers = "server/tasks/handlers.ts";
  const message = (source: string) =>
    `server/ may not import \`${source}\`: client/ and app/ (outside app/api/) are views and bindings, bundled into the app. Move what both sides need into core/.`;
  tester.run("no-client-in-server", rule("no-client-in-server"), {
    valid: [
      inFile(handlers, 'import { createTask } from "@/core/tasks/operations";'),
      inFile(handlers, 'import { db } from "../db/client";'),
      inFile(handlers, 'import { GET } from "../../app/api/ops/[...op]+api";'),
      inFile(handlers, 'import { drizzle } from "drizzle-orm/postgres-js";'),
      inFile("client/features/tasks/TasksScreen.tsx", 'import { Row } from "../../components/Row";'),
      inFile("app/api/tasks+api.ts", 'import { Row } from "@/client/components/Row";'),
    ],
    invalid: [
      { ...inFile(handlers, 'import { formatTask } from "@/client/features/tasks/format";'), errors: [{ message: message("@/client/features/tasks/format") }] },
      { ...inFile(handlers, 'import type { RowProps } from "../../client/components/Row";'), errors: [{ messageId: "appCode" }] },
      { ...inFile(handlers, 'import TasksRoute from "../../app/(main)/tasks";'), errors: [{ messageId: "appCode" }] },
      { ...inFile(handlers, 'export * from "@/client/logic/tasks";'), errors: [{ messageId: "appCode" }] },
    ],
  });
});

describe("ops/definition-no-server-imports", () => {
  const definitions = "shared/ops/events.ts";
  const define = 'defineOperation({ name: "events.get" });';
  tester.run("definition-no-server-imports", rule("definition-no-server-imports"), {
    valid: [
      inFile(definitions, `import * as z from "zod"; import { defineOperation } from "@mrmeg/ops"; ${define}`),
      inFile(definitions, `import { money } from "../../core/money"; import { slots } from "@/core/slots"; ${define}`),
      // A file that defines nothing may import what its layer allows.
      inFile("server/events/handlers.ts", 'import { db } from "../db"; import { implement } from "../ops"; implement(getEvent, async () => ({}));'),
      // core/ files are held by ops/core-imports instead.
      inFile("core/events/operations.ts", `import { db } from "../../server/db"; ${define}`),
    ],
    invalid: [
      {
        ...inFile(definitions, `import * as z from "zod"; import { db } from "../../server/db"; ${define}`),
        errors: [
          {
            message:
              "This file calls defineOperation, so the app and every other caller import it, and `../../server/db` would come along. A definitions file imports only zod, `@mrmeg/ops` and files inside core/: move the code that needs `../../server/db` into the operation's handler in server/.",
          },
        ],
      },
      { ...inFile(definitions, `import { implement } from "@mrmeg/ops/server"; ops.${define}`), errors: [{ messageId: "definitionImport" }] },
      { ...inFile(definitions, `import { common } from "./common"; ${define}`), errors: [{ messageId: "definitionImport" }] },
      { ...inFile("client/features/events/defs.ts", `import { useState } from "react"; ${define}`), errors: [{ messageId: "definitionImport" }] },
      { ...inFile("server/events/defs.ts", `${define} import { db } from "../db";`), errors: [{ messageId: "definitionImport" }] },
    ],
  });
});

describe("ops/no-loose-output", () => {
  const file = "core/events/operations.ts";
  const loose = (method: string) =>
    `\`${method}\` keeps unknown fields in an operation's output. The server strips unknown fields through the output schema, so a loose schema leaks columns. List every field the caller may see in a \`z.object({ … })\` instead.`;
  tester.run("no-loose-output", rule("no-loose-output"), {
    valid: [
      plainFile(file, "defineOperation({ name: \"a.b\", output: z.object({ id: z.string() }) });"),
      plainFile(file, "const row = z.object({ id: z.string() }); defineOperation({ output: row.extend({ title: z.string() }) });"),
      plainFile(file, "defineOperation({ input: z.looseObject({}), output: z.object({}) });"),
      plainFile(file, "const meta = z.object({}).passthrough(); defineOperation({ output: z.object({ id: z.string() }) });"),
      plainFile(file, "const passthrough = 1; defineOperation({ output: z.object({ passthrough: z.number() }) });"),
      plainFile("server/x.ts", "const row = z.object({}).loose(); parse(row);"),
    ],
    invalid: [
      { ...plainFile(file, "defineOperation({ output: z.looseObject({ id: z.string() }) });"), errors: [{ message: loose("z.looseObject()") }] },
      { ...plainFile(file, "defineOperation({ output: z.object({ id: z.string() }).loose() });"), errors: [{ message: loose(".loose()") }] },
      { ...plainFile(file, "defineOperation({ output: z.object({ id: z.string() }).passthrough() });"), errors: [{ message: loose(".passthrough()") }] },
      { ...plainFile(file, "defineOperation({ output: z.object({ id: z.string() }).catchall(z.unknown()) });"), errors: [{ message: loose(".catchall()") }] },
      { ...plainFile(file, "defineOperation({ output: z.object({ items: z.array(z.looseObject({})) }) });"), errors: [{ messageId: "loose" }] },
      { ...plainFile(file, 'import { looseObject } from "zod"; defineOperation({ output: looseObject({}) });'), errors: [{ messageId: "loose" }] },
      // Followed through variables in the same file, however many hops.
      {
        ...plainFile(file, "const row = z.object({ id: z.string() }).passthrough(); const event = row.extend({ title: z.string() }); defineOperation({ output: event });"),
        errors: [{ message: loose(".passthrough()"), line: 1, column: 13 }],
      },
      { ...plainFile(file, "const output = z.object({}).loose(); defineOperation({ output });"), errors: [{ messageId: "loose" }] },
      { ...plainFile(file, "function shape() { return z.object({}).passthrough(); } defineOperation({ output: shape() });"), errors: [{ messageId: "loose" }] },
      // One report for a schema two definitions share.
      {
        ...plainFile(file, "const row = z.object({}).loose(); defineOperation({ output: row }); defineOperation({ output: z.array(row) });"),
        errors: [{ messageId: "loose" }],
      },
    ],
  });
});

describe("ops/refuse-with-ctx", () => {
  const file = "server/events/handlers.ts";
  tester.run("refuse-with-ctx", rule("refuse-with-ctx"), {
    valid: [
      plainFile(file, 'implement(checkout, async (input, ctx) => { throw ctx.refuse("sold_out"); });'),
      plainFile(file, 'implement(checkout, async () => { throw new Error("bug"); });'),
      // A transport or a test helper may build refusals: it implements nothing.
      plainFile("server/http/transport.ts", 'throw new OpError("forbidden");'),
    ],
    invalid: [
      {
        ...plainFile(file, 'implement(checkout, async () => { throw new OpError("sold_out"); });'),
        errors: [
          {
            message:
              "Use `throw ctx.refuse(code)` in a handler, not `throw new OpError(…)`: `ctx.refuse` only type-checks the codes this definition declares and attaches its sentence, and the runtime turns an undeclared code into `internal`.",
          },
        ],
      },
      {
        ...plainFile(file, 'function check(event) { if (!event) throw new OpError("event_not_found"); } export const h = implement(getEvent, async () => { check(null); return {}; });'),
        errors: [{ messageId: "refuse" }],
      },
      { ...plainFile(file, 'export const h = ops.implement(getEvent, async () => { throw new errors.OpError("gone"); });'), errors: [{ messageId: "refuse" }] },
    ],
  });
});

describe("opsLint()", () => {
  const linter = new Linter({ cwd: ROOT });
  const base: Linter.Config = { files: ["**/*.{ts,tsx}"], languageOptions: { parser: tsParser, ecmaVersion: 2022, sourceType: "module" } };
  const lint = (configs: Linter.Config[], path: string, code: string) =>
    linter.verify(code, [base, ...configs], at(path)).map((message) => message.ruleId);

  test("returns flat-config objects that register every rule under ops/", () => {
    const [config, ...rest] = opsLint();
    expect(rest).toEqual([]);
    expect(Object.keys(config!.rules!).sort()).toEqual([
      "ops/client-logic-imports",
      "ops/core-imports",
      "ops/definition-no-server-imports",
      "ops/no-client-in-server",
      "ops/no-loose-output",
      "ops/no-server-in-client",
      "ops/refuse-with-ctx",
    ]);
    expect(Object.keys(plugin.rules!).map((name) => `ops/${name}`).sort()).toEqual(Object.keys(config!.rules!).sort());
  });

  test("lints each layer through ESLint's own config resolution", () => {
    const configs = opsLint({ root: ROOT });
    expect(lint(configs, "client/features/tasks/TasksScreen.tsx", 'import { db } from "@/server/db";')).toEqual(["ops/no-server-in-client"]);
    expect(lint(configs, "core/tasks/operations.ts", 'import { db } from "../../server/db";')).toEqual(["ops/core-imports"]);
    expect(lint(configs, "client/logic/tasks/draft.ts", 'import { useState } from "react";')).toEqual(["ops/client-logic-imports"]);
    expect(lint(configs, "server/tasks/handlers.ts", 'import { Row } from "@/client/Row"; implement(x, async () => { throw new OpError("x"); });')).toEqual([
      "ops/no-client-in-server",
      "ops/refuse-with-ctx",
    ]);
    expect(lint(configs, "app/api/ops/[...op]+api.ts", 'import { handler } from "@/server/ops";')).toEqual([]);
  });

  test("exempts web loader modules from ops/no-server-in-client, by file name, and only that rule", () => {
    const load = 'export const load = async () => (await import("@/server/ops/loader")).loadOperation;';
    expect(lint(opsLint({ root: ROOT }), "client/features/tasks/loader.ts", load)).toEqual([]);
    expect(lint(opsLint({ root: ROOT }), "client/features/server-alpha/catalog.loader.ts", load)).toEqual([]);
    expect(lint(opsLint({ root: ROOT }), "client/features/tasks/loaders.ts", load)).toEqual(["ops/no-server-in-client"]);
    expect(lint(opsLint({ root: ROOT, loaderFiles: ["data.ts"] }), "client/features/tasks/loader.ts", load)).toEqual(["ops/no-server-in-client"]);
    expect(lint(opsLint({ root: ROOT, loaderFiles: ["data.ts"] }), "client/features/tasks/data.ts", load)).toEqual([]);
    // A loader under client/logic/ is still framework-free; its other rules hold.
    expect(lint(opsLint({ root: ROOT }), "client/logic/tasks/loader.ts", 'import { useState } from "react";')).toEqual(["ops/client-logic-imports"]);
  });

  test("leaves tests out by default, and takes files, ignores and folder names", () => {
    const code = 'import { db } from "@/server/db";';
    expect(lint(opsLint({ root: ROOT }), "client/features/tasks/__tests__/TasksScreen.test.tsx", code)).toEqual([]);
    expect(lint(opsLint({ root: ROOT, ignores: [] }), "client/features/tasks/__tests__/TasksScreen.test.tsx", code)).toEqual(["ops/no-server-in-client"]);
    expect(lint(opsLint({ root: ROOT, files: ["client/**/*.ts"] }), "client/features/tasks/TasksScreen.tsx", code)).toEqual([]);
    expect(lint(opsLint({ root: ROOT, server: "backend" }), "client/features/tasks/TasksScreen.tsx", code)).toEqual([]);
    expect(lint(opsLint({ root: ROOT, server: "backend" }), "client/features/tasks/TasksScreen.tsx", 'import { db } from "@/backend/db";')).toEqual([
      "ops/no-server-in-client",
    ]);
    expect(lint(opsLint({ root: ROOT, aliases: { "~/": "" } }), "client/features/tasks/TasksScreen.tsx", 'import { db } from "~/server/db";')).toEqual([
      "ops/no-server-in-client",
    ]);
  });

  test("the package's own fixture app keeps every rule", () => {
    const appRoot = join(__dirname, "app");
    const files = (function walk(dir: string): string[] {
      return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : path.endsWith(".ts") ? [path] : [];
      });
    })(appRoot);
    const fixtureLinter = new Linter({ cwd: appRoot });
    const reports = files.flatMap((file) =>
      fixtureLinter
        .verify(readFileSync(file, "utf8"), [base, ...opsLint({ root: appRoot })], file)
        .map((message) => `${relative(appRoot, file)}:${message.line} ${message.ruleId ?? "parse error"}: ${message.message}`),
    );
    // Definitions in core/, handlers in server/: the layers the rules hold are all there.
    expect(files.map((file) => relative(appRoot, file).split("/")[0]).filter((top, i, all) => all.indexOf(top) === i).sort()).toEqual([
      "core",
      "harness.ts",
      "saved",
      "server",
    ]);
    expect(reports).toEqual([]);
  });

  test("can be spread more than once: every call shares one plugin object", () => {
    const configs = [...opsLint({ root: ROOT }), ...opsLint({ root: ROOT, files: ["core/**/*.ts"] })];
    expect(configs[0]!.plugins!.ops).toBe(configs[1]!.plugins!.ops);
    expect(lint(configs, "core/tasks/operations.ts", 'import { db } from "../../server/db";')).toEqual(["ops/core-imports"]);
  });
});
