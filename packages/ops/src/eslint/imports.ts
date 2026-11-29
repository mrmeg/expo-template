/**
 * Every way a module names another, as one stream of `{ node, source,
 * typeOnly }`: static imports and re-exports, `import x = require(…)`,
 * dynamic `import(…)`, `require(…)`, and TypeScript's import type
 * (`typeof import(…)`). Type-only means erased from the output: `import
 * type`, `export type … from`, an import whose every specifier is `type`, and
 * the import type.
 */
import type { Rule } from "eslint";

/** The few AST fields these rules read, from ESTree and typescript-eslint's extensions. */
export interface AstNode {
  type: string;
  [key: string]: unknown;
}

export interface FoundImport {
  node: AstNode;
  source: string;
  typeOnly: boolean;
}

function literal(node: unknown): string | null {
  const value = (node as { type?: string; value?: unknown } | null | undefined)?.value;
  return (node as { type?: string } | null)?.type === "Literal" && typeof value === "string" ? value : null;
}

function allSpecifiers(node: AstNode, kind: "importKind" | "exportKind"): boolean {
  const specifiers = (node.specifiers as AstNode[] | undefined) ?? [];
  return specifiers.length > 0 && specifiers.every((specifier) => specifier[kind] === "type");
}

/** A listener for each import form, calling `found` once per import. */
export function importListeners(found: (entry: FoundImport) => void): Rule.RuleListener {
  const listeners: Record<string, (node: AstNode) => void> = {
    ImportDeclaration(node) {
      const source = literal(node.source);
      if (source === null) return;
      found({ node, source, typeOnly: node.importKind === "type" || allSpecifiers(node, "importKind") });
    },
    ExportNamedDeclaration(node) {
      const source = literal(node.source);
      if (source === null) return;
      found({ node, source, typeOnly: node.exportKind === "type" || allSpecifiers(node, "exportKind") });
    },
    ExportAllDeclaration(node) {
      const source = literal(node.source);
      if (source === null) return;
      found({ node, source, typeOnly: node.exportKind === "type" });
    },
    TSImportEqualsDeclaration(node) {
      const reference = node.moduleReference as AstNode | undefined;
      if (reference?.type !== "TSExternalModuleReference") return;
      const source = literal(reference.expression);
      if (source !== null) found({ node, source, typeOnly: node.importKind === "type" });
    },
    ImportExpression(node) {
      const source = literal(node.source);
      if (source !== null) found({ node, source, typeOnly: false });
    },
    CallExpression(node) {
      const callee = node.callee as AstNode | undefined;
      const args = node.arguments as AstNode[] | undefined;
      if (callee?.type !== "Identifier" || callee.name !== "require" || args?.length !== 1) return;
      const source = literal(args[0]);
      if (source !== null) found({ node, source, typeOnly: false });
    },
    TSImportType(node) {
      // typescript-eslint 8 puts the specifier in `source`; earlier versions in `argument.literal`.
      const source = literal(node.source) ?? literal((node.argument as AstNode | undefined)?.literal);
      if (source !== null) found({ node, source, typeOnly: true });
    },
  };
  return listeners as unknown as Rule.RuleListener;
}

/** The callee's name: `name(…)` or `anything.name(…)`. */
export function calleeName(node: AstNode): string | null {
  const callee = node.callee as AstNode | undefined;
  if (!callee) return null;
  if (callee.type === "Identifier") return String(callee.name);
  if (callee.type === "MemberExpression" && !callee.computed) {
    const property = callee.property as AstNode;
    return property.type === "Identifier" ? String(property.name) : null;
  }
  return null;
}

/** Run every listener in `lists` for the node types they share. */
export function mergeListeners(...lists: Rule.RuleListener[]): Rule.RuleListener {
  const merged: Record<string, ((node: never) => void)[]> = {};
  for (const list of lists) {
    for (const [type, listener] of Object.entries(list)) {
      if (typeof listener === "function") (merged[type] ??= []).push(listener as (node: never) => void);
    }
  }
  return Object.fromEntries(
    Object.entries(merged).map(([type, listeners]) => [type, (node: never) => listeners.forEach((listener) => listener(node))]),
  ) as Rule.RuleListener;
}
