/**
 * `@mrmeg/ops/mcp`: the operations an assistant may use, as MCP tool
 * descriptors, and `callTool` to run one as the assistant. No MCP SDK: an
 * app's MCP server returns `tools` from `tools/list` and `callTool(...)` from
 * `tools/call`.
 */
import * as z from "zod";

import { isOperation, refusalMessage, type AnyOperation } from "../operation";
import { isOpError } from "../errors";
import type { OpsIdentity, Runtime } from "../server/runtime";

/** The common limit across model APIs for a tool name. */
export const MAX_TOOL_NAME_LENGTH = 64;
const TOOL_NAME = /^[a-zA-Z0-9_-]+$/;

export interface JsonObjectSchema {
  readonly type: "object";
  readonly [key: string]: unknown;
}

export interface ToolAnnotations {
  readonly title: string;
  readonly readOnlyHint: boolean;
  readonly destructiveHint: boolean;
  readonly openWorldHint: boolean;
}

export interface ToolDescriptor {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: JsonObjectSchema;
  /**
   * Absent for an operation that asks for confirmation outside the app: its
   * call may answer "waiting for approval", which cannot conform to the
   * output schema MCP would then require.
   */
  readonly outputSchema?: JsonObjectSchema;
  readonly annotations: ToolAnnotations;
  readonly _meta: { readonly "mrmeg/operation": string };
}

export interface CallToolResult {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError: boolean;
  _meta?: Record<string, unknown>;
}

/** `events.update` -> `events_update`, checked against the 64-character limit. */
export function toolName(operation: string): string {
  const name = operation.replace(/\./g, "_");
  if (name.length > MAX_TOOL_NAME_LENGTH) {
    throw new Error(`@mrmeg/ops: tool name "${name}" is ${name.length} characters; the limit is ${MAX_TOOL_NAME_LENGTH}. Shorten the operation name.`);
  }
  if (!TOOL_NAME.test(name)) throw new Error(`@mrmeg/ops: tool name "${name}" may only use letters, digits, _ and -`);
  return name;
}

function objectSchema(definition: AnyOperation, which: "input" | "output"): JsonObjectSchema {
  const schema = z.toJSONSchema(definition[which], { io: which }) as Record<string, unknown>;
  if (schema.type !== "object") {
    throw new Error(`@mrmeg/ops: ${definition.name} ${which} must be a z.object() to be an assistant tool (MCP requires an object at the root)`);
  }
  return schema as JsonObjectSchema;
}

export function describeTool(definition: AnyOperation): ToolDescriptor {
  if (!(definition.surfaces ?? []).includes("assistant")) throw new Error(`@mrmeg/ops: ${definition.name} is not on the assistant surface`);
  if (definition.tags?.includes("money")) throw new Error(`@mrmeg/ops: ${definition.name} is tagged money and may not be an assistant tool`);
  if (!definition.description?.trim()) throw new Error(`@mrmeg/ops: ${definition.name} needs a description to be an assistant tool`);
  const readOnly = definition.kind === "read";
  return {
    name: toolName(definition.name),
    title: definition.title,
    description: definition.description,
    inputSchema: objectSchema(definition, "input"),
    ...(definition.confirm === "outside-app" ? {} : { outputSchema: objectSchema(definition, "output") }),
    annotations: {
      title: definition.title,
      readOnlyHint: readOnly,
      destructiveHint: !readOnly && definition.destructive,
      openWorldHint: definition.openWorld,
    },
    _meta: { "mrmeg/operation": definition.name },
  };
}

/** The assistant tools in a registry: every definition whose surfaces include the assistant. */
export function listAssistantTools(definitions: Iterable<AnyOperation>): ToolDescriptor[] {
  const tools: ToolDescriptor[] = [];
  const seen = new Set<string>();
  for (const definition of definitions) {
    if (!isOperation(definition) || definition.internal || !(definition.surfaces ?? []).includes("assistant")) continue;
    const tool = describeTool(definition);
    if (seen.has(tool.name)) throw new Error(`@mrmeg/ops: two operations map to tool "${tool.name}"`);
    seen.add(tool.name);
    tools.push(tool);
  }
  return tools;
}

export interface ToolCaller<Id> {
  identity: Id | null;
  /** The assistant connection (the MCP session or OAuth grant). */
  connectionId?: string;
  /** MCP has no idempotency key; pass one if the host has a stable id for the call. A create gets a fresh one otherwise. */
  idempotencyKey?: string;
}

function issueSummary(details: unknown): string {
  const issues = (details as { issues?: { path?: PropertyKey[]; message?: string }[] } | null)?.issues;
  if (!Array.isArray(issues) || issues.length === 0) return "";
  return ` (${issues
    .slice(0, 5)
    .map((issue) => `${(issue.path ?? []).map(String).join(".") || "input"}: ${issue.message ?? "invalid"}`)
    .join("; ")})`;
}

export function createAssistantTools<Db, Id extends OpsIdentity>(runtime: Runtime<Db, Id>) {
  const tools = listAssistantTools(runtime.definitions);
  const byTool = new Map(tools.map((tool) => [tool.name, runtime.get(tool._meta["mrmeg/operation"])!]));

  async function callTool(name: string, args: unknown, caller: ToolCaller<Id>): Promise<CallToolResult> {
    const definition = byTool.get(name);
    if (!definition) return { content: [{ type: "text", text: `There is no tool named ${name}.` }], isError: true };
    const idempotencyKey = caller.idempotencyKey ?? (definition.kind === "create" ? `assistant:${crypto.randomUUID()}` : null);
    try {
      const outcome = await runtime.callByName(definition.name, args ?? {}, {
        identity: caller.identity,
        caller: { surface: "assistant", ...(caller.connectionId ? { connectionId: caller.connectionId } : {}) },
        idempotencyKey,
      });
      if (outcome.status === "awaiting_confirmation") {
        return {
          content: [
            {
              type: "text",
              text: `Waiting for the user to approve "${definition.title}" in the app. Tell them to open the app to approve or decline it; nothing has changed yet.`,
            },
          ],
          isError: false,
          _meta: { "mrmeg/journalId": outcome.journalId, "mrmeg/status": "awaiting_confirmation" },
        };
      }
      const data = outcome.data as Record<string, unknown>;
      return {
        content: [{ type: "text", text: JSON.stringify(data) }],
        structuredContent: data,
        isError: false,
        _meta: { "mrmeg/journalId": outcome.journalId },
      };
    } catch (error) {
      if (!isOpError(error)) throw error;
      const sentence = error.message || refusalMessage(definition, error.code);
      const extra = error.code === "invalid_input" ? issueSummary(error.details) : "";
      return { content: [{ type: "text", text: `${sentence}${extra}` }], isError: true, _meta: { "mrmeg/code": error.code } };
    }
  }

  return { tools, callTool };
}
