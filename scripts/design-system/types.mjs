/**
 * The types file of the Claude design system: `components/index.d.ts`.
 *
 * It is documentation, read by people and agents on the Design System page,
 * not a file anything compiles against: one section per component holding the
 * declarations `tsc` emits for that component's source, with the imports
 * between files stripped, then three sections that gather what no single
 * component file holds (Glass with its materials, the looks, contrast).
 *
 * The declarations come from the same `tsconfig.build.json` the package build
 * uses, emitted in memory, so nothing here needs a `dist`.
 */
import { existsSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

const SOURCE = "packages/ui/src";

/** `// ── Button (packages/ui/src/components/Button.tsx) ──` */
const SECTION_HEADER = /^\/\/ ── (\S+) \((.*)\) ──$/;

/**
 * Emit `.d.ts` text for source files of `packages/ui/src` (paths relative to
 * it), without writing anything. Returns a Map of source path to declarations.
 */
export function emitDeclarations(root, files) {
  const configPath = join(root, "packages", "ui", "tsconfig.build.json");
  const config = ts.getParsedCommandLineOfConfigFile(
    configPath,
    { noEmit: false, declaration: true, emitDeclarationOnly: true },
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic(diagnostic) {
        throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"));
      },
    }
  );
  // Every file the package build compiles is a root, as in `tsc -p`, so a
  // declaration is inferred against the same program the published types are.
  const program = ts.createProgram({ rootNames: config.fileNames, options: config.options });
  const declarations = new Map();
  for (const file of files) {
    const sourceFile = program.getSourceFile(join(root, SOURCE, file));
    if (!sourceFile) throw new Error(`${SOURCE}/${file} is not part of ${relative(root, configPath)}`);
    let text;
    const result = program.emit(sourceFile, (_name, contents) => (text = contents), undefined, true);
    if (text === undefined) {
      const reason = result.diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n")).join("; ");
      throw new Error(`tsc emitted no declarations for ${SOURCE}/${file}${reason ? `: ${reason}` : ""}`);
    }
    declarations.set(file, text);
  }
  return declarations;
}

/**
 * Drop the `import` statements of a declaration file, single- or multi-line,
 * and end it with one newline. A re-export (`export … from`) stays: it is part
 * of what the file offers.
 */
export function stripImports(text) {
  const kept = [];
  let insideImport = false;
  for (const line of text.split("\n")) {
    if (insideImport) {
      if (/from ["'].*["'];\s*$/.test(line)) insideImport = false;
      continue;
    }
    if (/^import /.test(line)) {
      if (!/from ["'].*["'];\s*$|^import ["'].*["'];\s*$/.test(line)) insideImport = true;
      continue;
    }
    kept.push(line);
  }
  return `${kept.join("\n").replace(/^\n+|\n+$/g, "")}\n`;
}

/**
 * A sibling re-export as the published package spells it (`./iconTypes.js`):
 * its build appends the extension, and this file quotes the package.
 */
function withPublishedExtensions(text) {
  return text.replace(/(from "\.\/[A-Za-z]+)(";)/g, "$1.js$2");
}

const parse = (text) => ts.createSourceFile("declarations.d.ts", text, ts.ScriptTarget.Latest, true);

/** A node's text with the doc comment above it, each line as emitted. */
function withDocComment(node, sourceFile) {
  return sourceFile.text.slice(node.getFullStart(), node.getEnd()).replace(/^\n+/, "");
}

function statementName(statement) {
  if (ts.isVariableStatement(statement)) return statement.declarationList.declarations[0]?.name.getText();
  return statement.name?.getText();
}

function findStatement(sourceFile, name, file) {
  const statement = sourceFile.statements.find((candidate) => statementName(candidate) === name);
  if (!statement) throw new Error(`${SOURCE}/${file} no longer declares \`${name}\`; update scripts/design-system/types.mjs`);
  return statement;
}

/** The named top-level declarations of a file, each with its doc comment. */
function pick(declarations, file, names) {
  const sourceFile = parse(declarations.get(file));
  return names.map((name) => `${withDocComment(findStatement(sourceFile, name, file), sourceFile)}\n`).join("");
}

/** Every property a type alias, an interface or a function's return type spells out. */
function membersOf(statement) {
  if (ts.isInterfaceDeclaration(statement)) return [...statement.members];
  const members = [];
  const visit = (type) => {
    if (!type) return;
    if (ts.isTypeLiteralNode(type)) members.push(...type.members);
    else if (ts.isIntersectionTypeNode(type)) type.types.forEach(visit);
  };
  visit(statement.type);
  return members;
}

/**
 * A type made of a few named members of larger ones, each with its doc
 * comment, for a section that documents one concern of a wide type.
 * `from` is a list of `[file, declaration, memberNames]`.
 */
function excerpt(declarations, { doc, name, from }) {
  const lines = [`/** ${doc} */`, `type ${name} = {`];
  for (const [file, declaration, memberNames] of from) {
    const sourceFile = parse(declarations.get(file));
    const members = membersOf(findStatement(sourceFile, declaration, file));
    for (const memberName of memberNames) {
      const member = members.find((candidate) => candidate.name?.getText() === memberName);
      if (!member) {
        throw new Error(`\`${declaration}\` in ${SOURCE}/${file} no longer has \`${memberName}\`; update scripts/design-system/types.mjs`);
      }
      lines.push(withDocComment(member, sourceFile));
    }
  }
  lines.push("};");
  return `${lines.join("\n")}\n`;
}

/**
 * The sections after the components. `files` are the sources a section's
 * header names; `body` builds its text from their declarations.
 */
const GATHERED_SECTIONS = [
  {
    name: "Glass",
    files: ["components/Glass.tsx", "constants/materials.ts"],
    body: (d) => stripImports(d.get("components/Glass.tsx")) + stripImports(d.get("constants/materials.ts")),
  },
  {
    name: "Looks",
    files: ["state/looks.ts", "state/themeStore.ts", "hooks/useLitSurface.ts", "hooks/useOverlayEdge.ts"],
    // `SansPreset` is the one type a `Look` names that lives elsewhere.
    reads: ["constants/fonts.ts"],
    body: (d) =>
      stripImports(d.get("state/looks.ts")) +
      pick(d, "constants/fonts.ts", ["SansPreset"]) +
      pick(d, "state/themeStore.ts", ["TreatmentOverrides", "Treatment", "defaultTreatments"]) +
      stripImports(d.get("hooks/useLitSurface.ts")) +
      stripImports(d.get("hooks/useOverlayEdge.ts")),
  },
  {
    name: "Contrast",
    files: ["constants/colors.ts", "state/themeStore.ts", "hooks/useTheme.ts"],
    body: (d) =>
      pick(d, "constants/colors.ts", ["ResolvedContrast"]) +
      pick(d, "state/themeStore.ts", ["ContrastPreference"]) +
      pick(d, "constants/colors.ts", ["contrastColorOverrides", "rawMoreContrastColors", "resolveRawColor"]) +
      pick(d, "state/themeStore.ts", ["CONTRAST_STORAGE_KEY", "resolveContrastPreference"]) +
      excerpt(d, {
        doc: "The contrast fields of the theme store (`useThemeStore`), excerpted from `ThemeStore`.",
        name: "ThemeStoreContrastFields",
        from: [["state/themeStore.ts", "ThemeStore", ["userContrast", "systemContrast", "setContrast", "setSystemContrast"]]],
      }) +
      excerpt(d, {
        doc: "What `useTheme()` returns for contrast, excerpted from its return type.",
        name: "UseThemeContrastFields",
        from: [
          ["hooks/useTheme.ts", "ExtendedColorScheme", ["contrast"]],
          ["hooks/useTheme.ts", "useTheme", ["currentContrast", "setContrast"]],
        ],
      }),
  },
];

const GATHERED_NAMES = new Set(GATHERED_SECTIONS.map((section) => section.name));

/** `components/Button.tsx`, or `.ts` for a component that has no JSX. */
function componentSource(root, name) {
  const file = [".tsx", ".ts"].map((extension) => `components/${name}${extension}`).find((candidate) => existsSync(join(root, SOURCE, candidate)));
  if (!file) throw new Error(`no ${SOURCE}/components/${name}.tsx for the component "${name}" in scripts/design-system/components.json`);
  return file;
}

/** Component name to its source path from the repo root (`tokens.json` `meta.components`). */
export function componentSources(root, components) {
  return Object.fromEntries(components.map((name) => [name, `${SOURCE}/${componentSource(root, name)}`]));
}

/**
 * Build `index.d.ts`. `sha` and `version` go in its first line, so a reader
 * can tell which commit and release the declarations describe.
 */
export function buildTypes({ root, components, sha, version }) {
  // A component with a gathered section of its own (Glass) is documented there.
  const sections = components
    .filter((name) => !GATHERED_NAMES.has(name))
    .map((name) => {
      const file = componentSource(root, name);
      return { name, files: [file], body: (d) => withPublishedExtensions(stripImports(d.get(file))) };
    })
    .concat(GATHERED_SECTIONS);

  const needed = new Set(sections.flatMap((section) => [...section.files, ...(section.reads ?? [])]));
  const declarations = emitDeclarations(root, [...needed]);

  const lines = [
    `// @mrmeg/expo-ui component types (emitted by tsc from ${SOURCE} at ${sha}, @mrmeg/expo-ui ${version}; the Looks section adds \`SansPreset\` from ${SOURCE}/constants/fonts.ts and the treatment types and surface hooks from the files it names, and the Contrast section is excerpted from the files it names), one section per component.`,
    "// Documentation only: imports between files are stripped.",
    "",
  ];
  for (const section of sections) {
    lines.push(`// ── ${section.name} (${section.files.map((file) => `${SOURCE}/${file}`).join(", ")}) ──`);
    lines.push(section.body(declarations));
  }
  return lines.join("\n");
}

/** Split an `index.d.ts` into a Map of section name to body, in file order. */
export function splitSections(text) {
  const sections = new Map();
  let current = null;
  for (const line of text.split("\n")) {
    const header = SECTION_HEADER.exec(line);
    if (header) {
      current = [];
      sections.set(header[1], current);
    } else if (current) {
      current.push(line);
    }
  }
  return new Map([...sections].map(([name, body]) => [name, body.join("\n")]));
}
