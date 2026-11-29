/**
 * Rules about what goes inside a definition and a handler:
 *
 * - `ops/no-loose-output`: a `defineOperation` output schema never keeps
 *   unknown fields (`z.looseObject`, `.loose()`, `.passthrough()`,
 *   `.catchall(…)`), followed through variables declared in the same file.
 * - `ops/refuse-with-ctx`: in a file that calls `implement(…)`, a refusal is
 *   `throw ctx.refuse(code)`, never `throw new OpError(…)`.
 */
import type { Rule } from "eslint";

import { calleeName, type AstNode } from "../imports";

const LOOSE_METHODS = new Set(["looseObject", "loose", "passthrough", "catchall"]);

/** AST keys that are not children. */
const SKIP_KEYS = new Set(["parent", "loc", "range", "tokens", "comments", "typeAnnotation", "typeArguments", "typeParameters"]);

function isNode(value: unknown): value is AstNode {
  return typeof value === "object" && value !== null && typeof (value as { type?: unknown }).type === "string";
}

/** The `output` property's value in a `defineOperation({ … })` call. */
function outputOf(call: AstNode): AstNode | null {
  const [definition] = (call.arguments as AstNode[] | undefined) ?? [];
  if (definition?.type !== "ObjectExpression") return null;
  for (const property of definition.properties as AstNode[]) {
    if (property.type !== "Property" || property.computed) continue;
    const key = property.key as AstNode;
    const name = key.type === "Identifier" ? key.name : key.type === "Literal" ? key.value : null;
    if (name === "output") return property.value as AstNode;
  }
  return null;
}

interface ScopeLike {
  set: Map<string, { defs: { type: string; node: AstNode }[] }>;
  upper: ScopeLike | null;
}

export const noLooseOutput: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "an operation's output schema never keeps unknown fields" },
    schema: [],
    messages: {
      loose:
        "`{{method}}` keeps unknown fields in an operation's output. The server strips unknown fields through the output schema, so a loose schema leaks columns. List every field the caller may see in a `z.object({ … })` instead.",
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;
    const reported = new Set<AstNode>();

    /** Where a name in the output expression was declared in this file: its initializer or its function. */
    function declarations(identifier: AstNode): AstNode[] {
      let scope = sourceCode.getScope(identifier as never) as unknown as ScopeLike | null;
      const name = String(identifier.name);
      while (scope) {
        const variable = scope.set.get(name);
        if (variable) {
          return variable.defs.flatMap((def) => {
            if (def.type === "Variable" && isNode(def.node.init)) return [def.node.init];
            if (def.type === "FunctionName") return [def.node];
            return [];
          });
        }
        scope = scope.upper;
      }
      return [];
    }

    function walk(node: AstNode, seen: Set<AstNode>): void {
      if (seen.has(node)) return;
      seen.add(node);
      if (node.type === "CallExpression") {
        const callee = node.callee as AstNode;
        const method = calleeName(node);
        const zodCall = callee.type === "MemberExpression" || (callee.type === "Identifier" && method === "looseObject");
        if (method && LOOSE_METHODS.has(method) && zodCall && !reported.has(node)) {
          reported.add(node);
          const label = method === "looseObject" ? "z.looseObject()" : `.${method}()`;
          context.report({ node: node as never, messageId: "loose", data: { method: label } });
        }
      }
      if (node.type === "Identifier") {
        for (const declared of declarations(node)) walk(declared, seen);
        return;
      }
      for (const [key, value] of Object.entries(node)) {
        if (SKIP_KEYS.has(key)) continue;
        // A property name is not a reference: `z.object`, `{ title: … }`.
        if (key === "property" && node.type === "MemberExpression" && !node.computed) continue;
        if (key === "key" && node.type === "Property" && !node.computed) continue;
        if (Array.isArray(value)) {
          for (const child of value) if (isNode(child)) walk(child, seen);
        } else if (isNode(value)) {
          walk(value, seen);
        }
      }
    }

    return {
      CallExpression(node) {
        const call = node as unknown as AstNode;
        if (calleeName(call) !== "defineOperation") return;
        const output = outputOf(call);
        if (output) walk(output, new Set());
      },
    };
  },
};

export const refuseWithCtx: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "a handler refuses with throw ctx.refuse(code), not throw new OpError(...)" },
    schema: [],
    messages: {
      refuse:
        "Use `throw ctx.refuse(code)` in a handler, not `throw new OpError(…)`: `ctx.refuse` only type-checks the codes this definition declares and attaches its sentence, and the runtime turns an undeclared code into `internal`.",
    },
  },
  create(context) {
    const throws: AstNode[] = [];
    let implementsHere = false;
    return {
      ThrowStatement(node) {
        const argument = (node as unknown as AstNode).argument as AstNode | null;
        if (argument?.type === "NewExpression" && calleeName(argument) === "OpError") throws.push(argument);
      },
      CallExpression(node) {
        if (calleeName(node as unknown as AstNode) === "implement") implementsHere = true;
      },
      "Program:exit"() {
        if (!implementsHere) return;
        for (const node of throws) context.report({ node: node as never, messageId: "refuse" });
      },
    };
  },
};
