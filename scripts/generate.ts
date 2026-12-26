#!/usr/bin/env bun
/**
 * Generator CLI for scaffolding components, screens, hooks, and forms.
 *
 * Usage:
 *   bun scripts/generate.ts component MyButton
 *   bun scripts/generate.ts screen Settings
 *   bun scripts/generate.ts screen Inbox --read notes.list
 *   bun scripts/generate.ts hook Debounce
 *   bun scripts/generate.ts form ContactInfo
 *   bun scripts/generate.ts operation notes.archive [--kind read|create|update|delete]
 *
 * Or via the npm script:
 *   bun run generate component MyButton
 *
 * Pure helpers (`getPlannedFiles`, `validateName`, `toPascalCase`,
 * `toKebabCase`, etc.) are exported separately so the CLI behavior can be
 * unit-tested without writing files: a plan names the files to create and the
 * edits to make to existing ones (the operation registry, the definitions
 * file of a domain that already has one), given a reader for the files it
 * looks at. `main()` only runs when this module is the process entry point.
 */

import * as fs from "fs";
import * as path from "path";

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

const colors = {
  reset: "\x1b[0m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  gray: "\x1b[90m",
};

function log(message: string, color: keyof typeof colors = "reset") {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

export function toPascalCase(str: string): string {
  return str
    .replace(/[-_](.)/g, (_, char) => char.toUpperCase())
    .replace(/^./, (char) => char.toUpperCase());
}

export function toCamelCase(str: string): string {
  const pascal = toPascalCase(str);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

export function toKebabCase(str: string): string {
  return toPascalCase(str)
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/_/g, "-")
    .toLowerCase();
}

export type GeneratorType = "component" | "screen" | "hook" | "form" | "operation";

export type OperationKind = "read" | "create" | "update" | "delete";

export interface PlannedFile {
  /** Relative path from the project root. */
  relativePath: string;
  content: string;
}

/** A change to a file that already exists: its new content from its current one. */
export interface PlannedEdit {
  relativePath: string;
  apply: (source: string) => string;
}

export interface PlannedGeneration {
  type: GeneratorType;
  files: PlannedFile[];
  /** Existing files the generator changes (never overwrites). */
  edits?: PlannedEdit[];
  /** Lines printed after a successful write (import paths, next steps). */
  followUps: string[];
}

export interface PlanOptions {
  /** `screen --read <domain.verb>`: scaffold the screen over that read. */
  read?: string;
  /** `operation --kind`: default `read`. */
  kind?: OperationKind;
}

/** A project file's text, or null when it does not exist. Plans read through this, so tests can fake the tree. */
export type FileReader = (relativePath: string) => string | null;

const NO_FILES: FileReader = () => null;

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

function componentTemplate(name: string): string {
  const pascalName = toPascalCase(name);
  return `import { StyleProp, ViewStyle, StyleSheet, View } from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import type { Theme } from "@mrmeg/expo-ui/constants";

export interface ${pascalName}Props {
  /** Optional style override applied to the outer container. */
  style?: StyleProp<ViewStyle>;
}

/**
 * ${pascalName} component.
 *
 * Usage:
 * \`\`\`tsx
 * <${pascalName} />
 * \`\`\`
 */
export function ${pascalName}({ style }: ${pascalName}Props) {
  const { theme } = useTheme();
  const styles = createStyles(theme);

  return (
    <View style={[styles.container, style]}>
      <SansSerifText style={styles.text}>${pascalName} Component</SansSerifText>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      backgroundColor: theme.colors.card,
      padding: spacing.md,
      borderRadius: spacing.radiusMd,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    text: {
      color: theme.colors.foreground,
    },
  });
`;
}

function screenComponentTemplate(name: string): string {
  const pascalName = toPascalCase(name);
  return `import { View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText, SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import type { Theme } from "@mrmeg/expo-ui/constants";

export interface ${pascalName}ScreenProps {
  /** Optional style override applied to the SafeAreaView container. */
  style?: StyleProp<ViewStyle>;
}

/**
 * Reusable ${pascalName} screen template. Render directly from a route or
 * compose with other ${pascalName} variants in \`app/(main)/\`.
 */
export function ${pascalName}Screen({ style }: ${pascalName}ScreenProps = {}) {
  const { theme } = useTheme();
  const styles = createStyles(theme);

  return (
    <SafeAreaView style={[styles.container, style]} edges={["bottom"]}>
      <View style={styles.content}>
        <SansSerifBoldText style={styles.title}>${pascalName}</SansSerifBoldText>
        <SansSerifText style={styles.description}>
          This is the ${pascalName} screen template.
        </SansSerifText>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    content: {
      flex: 1,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
    },
    title: {
      fontSize: 24,
      color: theme.colors.foreground,
      marginBottom: spacing.sm,
    },
    description: {
      fontSize: 16,
      color: theme.colors.foreground,
      opacity: 0.7,
    },
  });
`;
}

function screenDemoTemplate(name: string): string {
  const pascalName = toPascalCase(name);
  return `import { ${pascalName}Screen } from "./Screen";

/**
 * Worked example for the ${pascalName} template. Holds the sample data/state;
 * this is what the route renders. Copy \`Screen.tsx\` for the reusable component.
 */
export default function ${pascalName}Demo() {
  return <${pascalName}Screen />;
}
`;
}

/** Puts the page's title and description in the server's HTML (pageSeo.ts). */
const ROUTE_METADATA = `import { routeMetadata } from "@/client/lib/pageSeo";

export const generateMetadata = routeMetadata;
`;

function screenRouteReexportTemplate(kebabName: string): string {
  return `${ROUTE_METADATA}export { default } from "@/client/templates/${kebabName}/demo";
`;
}

function screenMetaTemplate(name: string): string {
  const kebabName = toKebabCase(name);
  const label = toPascalCase(name);
  return `import type { ScreenTemplateEntry } from "../types";

export const meta: ScreenTemplateEntry = {
  id: "${kebabName}",
  route: "/(main)/(demos)/screen-${kebabName}",
  label: "${label}",
  description: "TODO: one-line description",
  icon: "panels-top-left",
  order: 999,
};
`;
}

function screenReadmeTemplate(name: string): string {
  const pascalName = toPascalCase(name);
  const kebabName = toKebabCase(name);
  return `# ${pascalName} template

TODO: describe what this template is for.

## Files

- \`Screen.tsx\` — the reusable, props-driven component (\`${pascalName}Screen\`). Copy this into your app.
- \`demo.tsx\` — a worked example with sample data; this is what the route renders.
- \`meta.ts\` — registry metadata that drives the Explore grid.

## Use it

\`\`\`tsx
import { ${pascalName}Screen } from "@/client/templates/${kebabName}/Screen";
\`\`\`

Route: \`/(main)/(demos)/screen-${kebabName}\`
`;
}

function hookTemplate(name: string): string {
  const rawName = name.replace(/^use/i, "");
  const pascalName = toPascalCase(rawName);
  const hookName = `use${pascalName}`;
  const optionsType = `${pascalName}Options`;
  const resultType = `${pascalName}Result`;

  return `import { useState } from "react";

export interface ${optionsType} {
  /** Initial value returned by the hook. */
  initialValue?: number;
}

export interface ${resultType} {
  value: number;
  setValue: (next: number) => void;
}

/**
 * ${hookName} — minimal scaffold returning a controlled value.
 * Replace with the real implementation for this hook.
 *
 * @example
 * \`\`\`tsx
 * const { value, setValue } = ${hookName}();
 * \`\`\`
 */
export function ${hookName}(options: ${optionsType} = {}): ${resultType} {
  const [value, setValue] = useState(options.initialValue ?? 0);
  return { value, setValue };
}
`;
}

function formTemplate(name: string): string {
  const pascalName = toPascalCase(name);
  const camelName = toCamelCase(name);
  return `import { View, StyleSheet } from "react-native";
import * as z from "zod/mini";
import {
  FormProvider,
  FormTextInput,
  useForm,
  zodResolver,
} from "@/client/lib/form";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { spacing } from "@mrmeg/expo-ui/constants";

// zod/mini tree-shakes far smaller than classic zod; keep form schemas on it.
const ${camelName}Schema = z.object({
  // Replace with the real fields for this form.
  example: z.string().check(z.minLength(1, "Required")),
});

export type ${pascalName}FormData = z.infer<typeof ${camelName}Schema>;

export interface ${pascalName}FormProps {
  /** Called when validation succeeds. */
  onSubmit: (data: ${pascalName}FormData) => void;
  /** Render the submit button in a loading state. */
  loading?: boolean;
}

/**
 * ${pascalName}Form — built on the shared form primitives in
 * \`@/client/lib/form\` so field components stay accessible and consistent.
 *
 * Usage:
 * \`\`\`tsx
 * <${pascalName}Form onSubmit={(data) => console.log(data)} />
 * \`\`\`
 */
export function ${pascalName}Form({ onSubmit, loading = false }: ${pascalName}FormProps) {
  const form = useForm<${pascalName}FormData>({
    resolver: zodResolver(${camelName}Schema),
    defaultValues: {
      example: "",
    },
  });

  return (
    <FormProvider form={form}>
      <View style={styles.container}>
        <FormTextInput
          name="example"
          control={form.control}
          label="Example"
          placeholder="Type something"
        />
        <Button onPress={form.handleSubmit(onSubmit)} loading={loading} fullWidth>
          Submit
        </Button>
      </View>
    </FormProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
});
`;
}

// ---------------------------------------------------------------------------
// Operations (`generate operation`, `generate screen --read`)
// ---------------------------------------------------------------------------

export const OPERATION_KINDS: readonly OperationKind[] = ["read", "create", "update", "delete"];

/** The lines `generate operation` inserts above, in server/ops/registry.ts. */
export const REGISTRY_FILE = "server/ops/registry.ts";
export const REGISTRY_IMPORTS_MARKER = "// generate:operation-imports";
export const REGISTRY_OPERATIONS_MARKER = "// generate:operations";
export const CORE_INDEX_FILE = "core/index.ts";

const OPERATION_NAME = /^[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*$/;

export interface OperationName {
  /** `domain.verb`. */
  name: string;
  domain: string;
  verb: string;
  /** The definition's export: `domainVerb`. */
  exportName: string;
  /** The implementation's export: `domainVerbHandler`. */
  handlerName: string;
}

/** `notes.archive` → its parts, or an error naming the rule. */
export function parseOperationName(raw: string): OperationName | { error: string } {
  if (!OPERATION_NAME.test(raw)) {
    return { error: `Operation names are domain.verb in lowerCamelCase (notes.archive, tasks.markAll), got "${raw}".` };
  }
  const [domain, verb] = raw.split(".") as [string, string];
  const exportName = `${domain}${toPascalCase(verb)}`;
  return { name: raw, domain, verb, exportName, handlerName: `${exportName}Handler` };
}

/** Insert `line` above the line holding `marker`, at the marker's indentation. */
export function insertBeforeMarker(source: string, marker: string, line: string, file: string): string {
  const lines = source.split("\n");
  const index = lines.findIndex((text) => text.trim() === marker);
  if (index === -1) throw new Error(`${file} has no "${marker}" line; put it back where new entries go.`);
  const indent = lines[index]!.match(/^\s*/)![0];
  lines.splice(index, 0, `${indent}${line}`);
  return lines.join("\n");
}

/** `notes.clearDone` → "Clear done notes". */
export function operationTitle(op: OperationName): string {
  const words = op.verb.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} ${op.domain}`;
}

function definitionsHeader(domain: string): string {
  return `/**
 * The ${domain} operations, as definitions. Every caller imports this file (the
 * app through the typed client, web loaders, the server's handlers in
 * \`server/${domain}/\`, the assistant tool list), so it imports only zod and
 * \`@mrmeg/ops\` (\`ops/core-imports\`).
 */
import * as z from "zod";

import { defineOperation } from "@mrmeg/ops";
`;
}

function outputSchema(kind: OperationKind): string {
  return kind === "read" ? "z.object({ items: z.array(z.object({ id: z.string() })) })" : "z.object({ ok: z.boolean() })";
}

function resultValue(kind: OperationKind): string {
  return kind === "read" ? "{ items: [] }" : "{ ok: true }";
}

function definitionTemplate(op: OperationName, kind: OperationKind): string {
  return `
/** TODO: what ${op.name} does, in one sentence a caller (and an assistant) can choose it by. */
export const ${op.exportName} = defineOperation({
  name: "${op.name}",
  title: "${operationTitle(op)}",
  kind: "${kind}",
  openWorld: false,
  access: "user",
  input: z.object({}),
  output: ${outputSchema(kind)},
});
`;
}

function handlerTemplate(op: OperationName, kind: OperationKind): string {
  return `import { ${op.exportName} } from "@/core/${op.domain}/operations";
import { implement } from "@/server/ops/ops";

/**
 * ${op.name}. The input arrives parsed; read and write through \`ctx.db\` (the
 * call's transaction) as \`ctx.identity.subject\`, refuse with
 * \`throw ctx.refuse(code)\` (declare the code in the definition's \`errors\`),
 * and queue side effects with \`ctx.effects.enqueue\`. Whatever this returns is
 * parsed through the definition's \`output\`.
 */
export const ${op.handlerName} = implement(${op.exportName}, async () => {
  return ${resultValue(kind)};
});
`;
}

function operationTestTemplate(op: OperationName, kind: OperationKind): string {
  const keyArg = kind === "create" ? ", key()" : "";
  const keyImport = kind === "create" ? "key, " : "";
  return `/**
 * @jest-environment node
 *
 * ${op.name} against a real Postgres, through the app's runtime. Needs
 * TEMPLATE_TEST_DATABASE_URL (\`bun run db:local\`).
 */
import { asCaller, refusalOf } from "@mrmeg/ops/testing";

import { ${op.exportName} } from "@/core/${op.domain}/operations";
import { createAppRuntime, type AppRuntime } from "@/server/ops/runtime";
import { alice, describeDb, ${keyImport}openTestDb, type TestDb } from "@/test/db";

describeDb("${op.name}", () => {
  let db: TestDb;
  let runtime: AppRuntime;

  beforeAll(async () => {
    db = await openTestDb();
    runtime = createAppRuntime(db.adapter, { logger: { info() {}, warn() {}, error() {} } });
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });

  test("answers a signed-in caller", async () => {
    expect(await asCaller(runtime, alice).data(${op.exportName}, {}${keyArg})).toEqual(${resultValue(kind)});
  });

  test("refuses a signed-out caller", async () => {
    expect((await refusalOf(asCaller(runtime, null).call(${op.exportName}, {}${keyArg}))).code).toBe("unauthenticated");
  });
});
`;
}

/** The export name of the definition named `name` in a definitions file, or null. */
export function findDefinitionExport(source: string, name: string): { exportName: string; kind: string | null } | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`export const (\\w+) = defineOperation\\(\\{\\s*name: "${escaped}",([\\s\\S]*?)\\n\\}\\);`).exec(source);
  if (!match) return null;
  const kind = /\bkind: "(\w+)"/.exec(match[2] ?? "")?.[1] ?? null;
  return { exportName: match[1]!, kind };
}

function planOperation(raw: string, kind: OperationKind, readFile: FileReader): PlannedGeneration {
  const op = parseOperationName(raw);
  if ("error" in op) throw new Error(op.error);
  const definitionsPath = `core/${op.domain}/operations.ts`;
  const existing = readFile(definitionsPath);
  const files: PlannedFile[] = [];
  const edits: PlannedEdit[] = [];

  if (existing === null) {
    files.push({ relativePath: definitionsPath, content: definitionsHeader(op.domain) + definitionTemplate(op, kind) });
    edits.push({
      relativePath: CORE_INDEX_FILE,
      apply: (source) => `${source.replace(/\n*$/, "\n")}export * from "./${op.domain}/operations";\n`,
    });
  } else {
    if (findDefinitionExport(existing, op.name) || new RegExp(`export const ${op.exportName}\\b`).test(existing)) {
      throw new Error(`${definitionsPath} already defines ${op.name} (or exports ${op.exportName}).`);
    }
    if (!existing.includes("defineOperation")) {
      throw new Error(`${definitionsPath} does not import defineOperation; add the definition by hand.`);
    }
    edits.push({ relativePath: definitionsPath, apply: (source) => source.replace(/\n*$/, "\n") + definitionTemplate(op, kind) });
  }

  files.push(
    { relativePath: `server/${op.domain}/${op.verb}.ts`, content: handlerTemplate(op, kind) },
    { relativePath: `server/${op.domain}/__tests__/${op.verb}.db.test.ts`, content: operationTestTemplate(op, kind) },
  );
  edits.push({
    relativePath: REGISTRY_FILE,
    apply: (source) =>
      insertBeforeMarker(
        insertBeforeMarker(source, REGISTRY_IMPORTS_MARKER, `import { ${op.handlerName} } from "@/server/${op.domain}/${op.verb}";`, REGISTRY_FILE),
        REGISTRY_OPERATIONS_MARKER,
        `${op.handlerName},`,
        REGISTRY_FILE,
      ),
  });

  return {
    type: "operation",
    files,
    edits,
    followUps: [
      `Definition: ${op.exportName} in ${definitionsPath} (fill in its input, output, errors and description).`,
      `Handler: ${op.handlerName} in server/${op.domain}/${op.verb}.ts, registered in ${REGISTRY_FILE}.`,
      `Test: TEMPLATE_TEST_DATABASE_URL=$(bun run --silent db:local test-url) bun jest server/${op.domain}`,
      "Call it from the app with opsClient (client/lib/ops/client.ts); run `bun run ops:snapshot` when it is released.",
    ],
  };
}

function readScreenTemplate(name: string, op: OperationName, exportName: string): string {
  const pascalName = toPascalCase(name);
  return `import { StyleSheet, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { opQuery } from "@mrmeg/ops/react-query";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { Skeleton } from "@mrmeg/expo-ui/components/Skeleton";
import { spacing } from "@mrmeg/expo-ui/constants";

import { ${exportName} } from "@/core/${op.domain}/operations";
import { opsClient } from "@/client/lib/ops/client";

/**
 * ${pascalName}: the \`${op.name}\` read, through the operations client under
 * the query key \`["${op.name}", {}]\`. Next: render the view model's own
 * fields instead of the generic rows, move the copy into
 * \`client/features/i18n\`, and add a web loader (as
 * \`app/(main)/(demos)/tasks.tsx\` does) when the first HTML should carry the data.
 */
export default function ${pascalName}Screen() {
  const query = useQuery({ ...opQuery(opsClient, ${exportName}, {}), retry: false });

  return (
    <Screen edges={["bottom"]} scroll padded={false} contentContainerStyle={styles.content}>
      {query.isPending ? (
        <View style={styles.gutter}>
          <Skeleton height={44} />
          <Skeleton height={44} />
        </View>
      ) : query.isError ? (
        <EmptyState
          icon="circle-exclamation-point"
          title="Couldn't load this"
          description={query.error.message}
          actionLabel="Try again"
          onAction={() => void query.refetch()}
        />
      ) : (
        <ItemGroup title="${pascalName}">
          {Object.entries(query.data).map(([field, value]) => (
            <Item key={field}>
              <ItemContent>
                <ItemTitle>{field}</ItemTitle>
                <ItemDescription>{JSON.stringify(value)}</ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // No horizontal padding: the rows carry the screen's inset.
  content: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingVertical: spacing.md,
  },
  gutter: {
    paddingHorizontal: spacing.screenPadding,
    gap: spacing.sm,
  },
});
`;
}

function planReadScreen(name: string, read: string, readFile: FileReader): PlannedGeneration {
  const op = parseOperationName(read);
  if ("error" in op) throw new Error(op.error);
  const definitionsPath = `core/${op.domain}/operations.ts`;
  const source = readFile(definitionsPath);
  const found = source === null ? null : findDefinitionExport(source, op.name);
  if (!found) {
    throw new Error(
      `No definition named ${op.name} in ${definitionsPath}. Create it first: bun run generate operation ${op.name} --kind read`,
    );
  }
  if (found.kind !== "read") throw new Error(`${op.name} is a ${found.kind ?? "non-read"} operation; --read takes a read.`);
  const pascalName = toPascalCase(name);
  const kebabName = toKebabCase(name);
  const screenPath = `client/features/${kebabName}/${pascalName}Screen.tsx`;
  return {
    type: "screen",
    files: [
      { relativePath: screenPath, content: readScreenTemplate(name, op, found.exportName) },
      {
        relativePath: `app/(main)/(demos)/${kebabName}.tsx`,
        content: `${ROUTE_METADATA}export { default } from "@/client/features/${kebabName}/${pascalName}Screen";\n`,
      },
    ],
    followUps: [
      `Screen: ${screenPath}, over ${op.name} (${found.exportName}).`,
      `Route: /(main)/(demos)/${kebabName}`,
      `Page title and description: add "/${kebabName}" to client/lib/pageSeo.ts.`,
      "If the read takes required input, pass it to opQuery in place of {}.",
    ],
  };
}

// ---------------------------------------------------------------------------
// Generation plans
// ---------------------------------------------------------------------------

export interface ValidationResult {
  valid: boolean;
  warnings: string[];
}

export function validateName(name: string): ValidationResult {
  const warnings: string[] = [];

  if (!name || name.trim().length === 0) {
    return { valid: false, warnings: ["Name cannot be empty."] };
  }
  if (/\s/.test(name)) {
    return { valid: false, warnings: ["Name cannot contain spaces."] };
  }
  if (/^\d/.test(name)) {
    return { valid: false, warnings: ["Name cannot start with a number."] };
  }
  if (/[^a-zA-Z0-9\-_]/.test(name)) {
    return {
      valid: false,
      warnings: ["Name can only contain letters, numbers, hyphens, and underscores."],
    };
  }
  if (name !== toPascalCase(name) && !name.includes("-") && !name.includes("_")) {
    warnings.push(
      `Name "${name}" is not PascalCase. It will be converted to "${toPascalCase(name)}".`,
    );
  }

  return { valid: true, warnings };
}

export function getPlannedFiles(
  type: GeneratorType,
  name: string,
  options: PlanOptions = {},
  readFile: FileReader = NO_FILES,
): PlannedGeneration {
  const pascalName = toPascalCase(name);
  switch (type) {
  case "operation":
    return planOperation(name, options.kind ?? "read", readFile);
  case "component": {
    const relativePath = `packages/ui/src/components/${pascalName}.tsx`;
    return {
      type,
      files: [{ relativePath, content: componentTemplate(name) }],
      followUps: [
        `import { ${pascalName} } from "@mrmeg/expo-ui/components/${pascalName}";`,
        `Export ${pascalName} from packages/ui/src/components/index.ts before publishing.`,
      ],
    };
  }
  case "screen": {
    if (options.read) return planReadScreen(name, options.read, readFile);
    const kebabName = toKebabCase(name);
    const folder = `client/templates/${kebabName}`;
    const routePath = `app/(main)/(demos)/screen-${kebabName}.tsx`;
    return {
      type,
      files: [
        { relativePath: `${folder}/Screen.tsx`, content: screenComponentTemplate(name) },
        { relativePath: `${folder}/demo.tsx`, content: screenDemoTemplate(name) },
        { relativePath: `${folder}/meta.ts`, content: screenMetaTemplate(name) },
        { relativePath: `${folder}/README.md`, content: screenReadmeTemplate(name) },
        { relativePath: routePath, content: screenRouteReexportTemplate(kebabName) },
      ],
      followUps: [
        `Reusable component: @/client/templates/${kebabName}/Screen`,
        `Demo route: /(main)/(demos)/screen-${kebabName}`,
        `Fill in meta.ts (description, icon, order), then run \`bun run gen:templates\` to add it to the Explore grid.`,
      ],
    };
  }
  case "hook": {
    const rawName = name.replace(/^use/i, "");
    const hookPascal = toPascalCase(rawName);
    const hookName = `use${hookPascal}`;
    const relativePath = `client/hooks/${hookName}.ts`;
    return {
      type,
      files: [{ relativePath, content: hookTemplate(name) }],
      followUps: [
        `import { ${hookName} } from "@/client/hooks/${hookName}";`,
      ],
    };
  }
  case "form": {
    const relativePath = `client/components/forms/${pascalName}Form.tsx`;
    return {
      type,
      files: [{ relativePath, content: formTemplate(name) }],
      followUps: [
        `import { ${pascalName}Form } from "@/client/components/forms/${pascalName}Form";`,
        "Form primitives come from @/client/lib/form — no extra dependencies needed.",
      ],
    };
  }
  }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function showHelp() {
  log("\nUsage: bun run generate <type> <name> [options]\n", "blue");
  log("Types:", "yellow");
  log("  component  - Create a new UI component in packages/ui/src/components/");
  log("  screen     - Create a self-contained template in client/templates/<name>/ + route re-export in app/(main)/(demos)/");
  log("               --read <domain.verb>: instead, a screen over that read in client/features/<name>/ + its route");
  log("  hook       - Create a new hook in client/hooks/");
  log("  form       - Create a new form component in client/components/forms/ (uses @/client/lib/form primitives)");
  log("  operation  - Create an operation <domain.verb>: its definition in core/<domain>/operations.ts, a handler in");
  log("               server/<domain>/, a database test, and its line in server/ops/registry.ts");
  log("               --kind read|create|update|delete (default read)");
  log("\nExamples:", "yellow");
  log("  bun run generate component MyButton");
  log("  bun run generate screen Settings");
  log("  bun run generate screen Inbox --read notes.list");
  log("  bun run generate hook Debounce");
  log("  bun run generate form ContactInfo");
  log("  bun run generate operation notes.archive --kind update");
  log("");
}

function isGeneratorType(value: string): value is GeneratorType {
  return value === "component" || value === "screen" || value === "hook" || value === "form" || value === "operation";
}

/** `--read x`, `--read=x`, `--kind y`: the options after the type and the name. */
export function parseOptions(args: readonly string[]): PlanOptions | { error: string } {
  const options: PlanOptions = {};
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    const equals = arg.indexOf("=");
    const flag = equals === -1 ? arg : arg.slice(0, equals);
    if (flag !== "--read" && flag !== "--kind") return { error: `Unknown option "${arg}".` };
    const value = equals === -1 ? args[(index += 1)] : arg.slice(equals + 1);
    if (!value || value.startsWith("--")) return { error: `${flag} needs a value.` };
    if (flag === "--read") {
      options.read = value;
    } else if (OPERATION_KINDS.includes(value as OperationKind)) {
      options.kind = value as OperationKind;
    } else {
      return { error: `--kind is one of ${OPERATION_KINDS.join(", ")}, got "${value}".` };
    }
  }
  return options;
}

function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    showHelp();
    process.exit(0);
  }

  const [rawType, name, ...rest] = args;

  if (!rawType || !name) {
    log("Error: Both type and name are required.", "red");
    showHelp();
    process.exit(1);
  }

  const type = rawType.toLowerCase();
  if (!isGeneratorType(type)) {
    log(`Error: Unknown type "${rawType}". Use "component", "screen", "hook", "form", or "operation".`, "red");
    showHelp();
    process.exit(1);
  }

  const options = parseOptions(rest);
  if ("error" in options) {
    log(`Error: ${options.error}`, "red");
    process.exit(1);
  }

  if (type !== "operation") {
    const { valid, warnings } = validateName(name);
    for (const w of warnings) log(`Warning: ${w}`, "yellow");
    if (!valid) process.exit(1);
  }

  const projectRoot = path.resolve(__dirname, "..");
  const readFile: FileReader = (relativePath) => {
    const abs = path.join(projectRoot, relativePath);
    return fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : null;
  };

  let plan: PlannedGeneration;
  try {
    plan = getPlannedFiles(type, name, options, readFile);
  } catch (error) {
    log(`Error: ${error instanceof Error ? error.message : String(error)}`, "red");
    process.exit(1);
  }

  // Collision check and every edit computed before any write — keeps the CLI atomic.
  for (const file of plan.files) {
    const abs = path.join(projectRoot, file.relativePath);
    if (fs.existsSync(abs)) {
      log(`Error: ${file.relativePath} already exists.`, "red");
      log("  To overwrite, delete the existing file first.", "gray");
      process.exit(1);
    }
  }
  const edited: PlannedFile[] = [];
  for (const edit of plan.edits ?? []) {
    const source = readFile(edit.relativePath);
    if (source === null) {
      log(`Error: ${edit.relativePath} is missing; the generator edits it.`, "red");
      process.exit(1);
    }
    try {
      edited.push({ relativePath: edit.relativePath, content: edit.apply(source) });
    } catch (error) {
      log(`Error: ${error instanceof Error ? error.message : String(error)}`, "red");
      process.exit(1);
    }
  }

  for (const file of plan.files) {
    const abs = path.join(projectRoot, file.relativePath);
    const dir = path.dirname(abs);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(abs, file.content);
    log(`Created: ${file.relativePath}`, "green");
  }
  for (const file of edited) {
    fs.writeFileSync(path.join(projectRoot, file.relativePath), file.content);
    log(`Updated: ${file.relativePath}`, "green");
  }

  if (plan.followUps.length > 0) {
    log("");
    for (const line of plan.followUps) log(`  ${line}`, "gray");
  }

  log("");
}

if (require.main === module) {
  main();
}
