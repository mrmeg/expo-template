/**
 * Snapshots of released operation definitions, and the rule that a released
 * definition only changes by addition: installed app versions keep calling it
 * as it was.
 *
 * A snapshot records, per definition (internal ones excluded): kind, access,
 * surfaces, error codes, and the JSON Schema of the input (as a caller sends
 * it) and of the output (as a caller receives it). Against a snapshot, a
 * definition may gain a new optional input field, a new output field, a new
 * error code or a new surface, and a registry may gain new operations.
 * Anything else is a breaking change, whose fix is a new operation name.
 *
 * The schemas are zod's own JSON Schema output, so a snapshot records the zod
 * version that wrote it: a zod upgrade can change the output of a definition
 * that did not change.
 */
import * as z from "zod";

import { isOperation, type Access, type AnyOperation, type OpKind } from "../operation";

export const SNAPSHOT_VERSION = 1;

/** The zod that emits the schemas here (the app's, since zod is a peer): `4.6.7`. */
export function zodVersion(): string {
  const { major, minor, patch } = z.core.version;
  return `${major}.${minor}.${patch}`;
}

export type JsonSchema = Record<string, unknown>;

export interface OperationSnapshot {
  readonly kind: OpKind;
  readonly access: Access;
  /** Beyond the app, which is always allowed. Sorted. */
  readonly surfaces: readonly string[];
  /** The declared refusal codes. Sorted. */
  readonly errors: readonly string[];
  readonly input: JsonSchema;
  readonly output: JsonSchema;
}

export interface Snapshot {
  readonly version: typeof SNAPSHOT_VERSION;
  /** The zod version that emitted the schemas. */
  readonly zod: string;
  /** Keyed by operation name, sorted. */
  readonly operations: { readonly [name: string]: OperationSnapshot };
}

function jsonSchema(definition: AnyOperation, which: "input" | "output"): JsonSchema {
  try {
    return z.toJSONSchema(definition[which], { io: which }) as JsonSchema;
  } catch (error) {
    throw new Error(
      `@mrmeg/ops: ${definition.name} ${which} cannot be written as JSON Schema (${error instanceof Error ? error.message : String(error)}). ` +
        "Use JSON types only: ISO strings for dates, no transforms in the output.",
    );
  }
}

/** The snapshot of every definition but the internal ones, stamped with the zod version that emitted its schemas. */
export function snapshotOf(definitions: Iterable<AnyOperation>, zod: string = zodVersion()): Snapshot {
  const byName = new Map<string, AnyOperation>();
  for (const definition of definitions) {
    if (definition.internal) continue;
    const other = byName.get(definition.name);
    if (other && other !== definition) throw new Error(`@mrmeg/ops: two different definitions are named "${definition.name}"`);
    byName.set(definition.name, definition);
  }
  const operations: Record<string, OperationSnapshot> = {};
  for (const name of [...byName.keys()].sort()) {
    const definition = byName.get(name)!;
    operations[name] = {
      kind: definition.kind,
      access: definition.access,
      surfaces: [...(definition.surfaces ?? [])].sort(),
      errors: Object.keys(definition.errors ?? {}).sort(),
      input: jsonSchema(definition, "input"),
      output: jsonSchema(definition, "output"),
    };
  }
  return { version: SNAPSHOT_VERSION, zod, operations };
}

/** The file's text: two-space JSON and a final newline, so rewriting an unchanged registry changes nothing. */
export function serializeSnapshot(snapshot: Snapshot): string {
  return `${JSON.stringify(snapshot, null, 2)}\n`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseSnapshot(text: string): Snapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("@mrmeg/ops: the snapshot file is not JSON. Restore it from version control, or write it again from the released code.");
  }
  if (!isObject(parsed) || parsed.version !== SNAPSHOT_VERSION || typeof parsed.zod !== "string" || !isObject(parsed.operations)) {
    throw new Error(`@mrmeg/ops: the snapshot file is not an ops-snapshot (version ${SNAPSHOT_VERSION}). Write it with ops-snapshot write.`);
  }
  for (const [name, entry] of Object.entries(parsed.operations)) {
    if (
      !isObject(entry) ||
      typeof entry.kind !== "string" ||
      entry.access === undefined ||
      !Array.isArray(entry.surfaces) ||
      !Array.isArray(entry.errors) ||
      !isObject(entry.input) ||
      !isObject(entry.output)
    ) {
      throw new Error(`@mrmeg/ops: the snapshot entry for "${name}" is incomplete. Write the snapshot again with ops-snapshot write.`);
    }
  }
  return parsed as unknown as Snapshot;
}

// --- the diff -----------------------------------------------------------------

export interface OperationDiff {
  readonly name: string;
  /** Changes an installed caller cannot absorb. */
  readonly breaking: readonly string[];
  /** Changes by addition, which are allowed. */
  readonly additions: readonly string[];
}

export interface SnapshotDiff {
  /** Released definitions that changed in a way that is not an addition (or are gone). */
  readonly broken: readonly OperationDiff[];
  /** Released definitions that changed only by addition. */
  readonly extended: readonly OperationDiff[];
  /** Operations in the registry but not in the snapshot. */
  readonly added: readonly string[];
  /** The zod version that wrote the snapshot, and the one that wrote the registry's schemas now. */
  readonly zod: { readonly released: string; readonly current: string };
}

function stableJson(value: unknown): string {
  const sort = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sort)
      : isObject(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((key) => [key, sort(v[key])]),
          )
        : v;
  return JSON.stringify(sort(value)) ?? "undefined";
}

function shown(value: unknown): string {
  const text = stableJson(value);
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

interface Changes {
  breaking: string[];
  additions: string[];
}

function at(field: string, keyword: string): string {
  return keyword ? `${field} (${keyword})` : field;
}

/**
 * Compare one schema node. `field` is where in the data it is
 * (`input.title`, `output.events[]`); `keyword` is the path of schema keywords
 * within that field (`maxLength`, `anyOf[1]`). An object node's properties are
 * compared by name: a new property is an addition when optional in an input,
 * or any new property in an output.
 */
function compareSchema(a: unknown, b: unknown, field: string, keyword: string, io: "input" | "output", changes: Changes): void {
  if (isObject(a) && isObject(b)) {
    const objectNode = isObject(a.properties) && isObject(b.properties);
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (objectNode && (key === "properties" || key === "required")) continue;
      if (!(key in b)) {
        changes.breaking.push(`${at(field, keyword ? `${keyword}.${key}` : key)}: removed (was ${shown(a[key])})`);
      } else if (!(key in a)) {
        changes.breaking.push(`${at(field, keyword ? `${keyword}.${key}` : key)}: added ${shown(b[key])}`);
      } else if (key === "items" && keyword === "") {
        compareSchema(a[key], b[key], `${field}[]`, "", io, changes);
      } else if (key === "additionalProperties" && keyword === "" && isObject(a[key]) && isObject(b[key])) {
        compareSchema(a[key], b[key], `${field}.*`, "", io, changes);
      } else {
        compareSchema(a[key], b[key], field, keyword ? `${keyword}.${key}` : key, io, changes);
      }
    }
    if (objectNode) compareProperties(a, b, field, keyword, io, changes);
    return;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.some(isObject)) {
    a.forEach((item, index) => compareSchema(item, b[index], field, `${keyword}[${index}]`, io, changes));
    return;
  }
  if (stableJson(a) !== stableJson(b)) changes.breaking.push(`${at(field, keyword)}: changed from ${shown(a)} to ${shown(b)}`);
}

function compareProperties(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  field: string,
  keyword: string,
  io: "input" | "output",
  changes: Changes,
): void {
  const before = a.properties as Record<string, unknown>;
  const after = b.properties as Record<string, unknown>;
  const requiredBefore = new Set(Array.isArray(a.required) ? (a.required as string[]) : []);
  const requiredAfter = new Set(Array.isArray(b.required) ? (b.required as string[]) : []);
  // A property inside a keyword (anyOf[0]) still belongs to the field: `output.x (anyOf[0]).y` reads worse than `output.x.y`.
  const child = (name: string) => (keyword ? `${field} (${keyword}).${name}` : `${field}.${name}`);
  for (const name of Object.keys(before)) {
    if (!(name in after)) {
      changes.breaking.push(`${child(name)}: removed`);
      continue;
    }
    compareSchema(before[name], after[name], child(name), "", io, changes);
    const was = requiredBefore.has(name);
    const now = requiredAfter.has(name);
    if (was && !now) changes.breaking.push(`${child(name)}: was required, now optional`);
    if (!was && now) changes.breaking.push(`${child(name)}: was optional, now required`);
  }
  for (const name of Object.keys(after)) {
    if (name in before) continue;
    if (io === "input" && requiredAfter.has(name)) {
      changes.breaking.push(`${child(name)}: new required input field (a new input field must be optional)`);
    } else {
      changes.additions.push(`${child(name)}: new ${io === "input" ? "optional input" : "output"} field`);
    }
  }
}

function compareOperation(name: string, released: OperationSnapshot, current: OperationSnapshot): OperationDiff {
  const changes: Changes = { breaking: [], additions: [] };
  if (released.kind !== current.kind) changes.breaking.push(`kind: changed from ${released.kind} to ${current.kind}`);
  if (stableJson(released.access) !== stableJson(current.access)) {
    changes.breaking.push(`access: changed from ${shown(released.access)} to ${shown(current.access)}`);
  }
  for (const [list, label] of [["surfaces", "surface"], ["errors", "error code"]] as const) {
    const before = new Set(released[list]);
    const after = new Set(current[list]);
    for (const item of before) if (!after.has(item)) changes.breaking.push(`${list}: ${label} "${item}" was removed`);
    for (const item of after) if (!before.has(item)) changes.additions.push(`${list}: new ${label} "${item}"`);
  }
  compareSchema(released.input, current.input, "input", "", "input", changes);
  compareSchema(released.output, current.output, "output", "", "output", changes);
  return { name, ...changes };
}

/** How the current registry differs from a released snapshot. */
export function diffSnapshots(released: Snapshot, current: Snapshot): SnapshotDiff {
  const broken: OperationDiff[] = [];
  const extended: OperationDiff[] = [];
  for (const name of Object.keys(released.operations).sort()) {
    const now = current.operations[name];
    if (!now) {
      broken.push({ name, breaking: ["removed, or made internal: installed app versions still call it"], additions: [] });
      continue;
    }
    const diff = compareOperation(name, released.operations[name]!, now);
    if (diff.breaking.length > 0) broken.push(diff);
    else if (diff.additions.length > 0) extended.push(diff);
  }
  const added = Object.keys(current.operations)
    .filter((name) => !(name in released.operations))
    .sort();
  return { broken, extended, added, zod: { released: released.zod, current: current.zod } };
}

/** The report `ops-snapshot check` prints. */
export function formatDiff(diff: SnapshotDiff, file: string): string {
  const lines: string[] = [];
  if (diff.broken.length > 0) {
    if (diff.zod.released !== diff.zod.current) {
      lines.push(
        `ops-snapshot: ${file} was written with zod ${diff.zod.released}, and this check ran with zod ${diff.zod.current}. The schemas were`,
        "emitted by a different zod version, so the differences below may come from the upgrade rather than from the",
        "definitions. Review them: if the definitions did not change, rewrite the snapshot with `ops-snapshot write`.",
        "",
      );
    }
    const count = diff.broken.length;
    lines.push(`ops-snapshot: ${count} released operation definition${count === 1 ? "" : "s"} in ${file} changed in a way installed callers cannot absorb:`, "");
    for (const operation of diff.broken) {
      lines.push(`  ${operation.name}`);
      for (const change of operation.breaking) lines.push(`    ${change}`);
      lines.push("");
    }
    const example = `${diff.broken[0]!.name}V2`;
    lines.push(
      "A released definition may only gain a new optional input field, a new output field, a new error code or a new surface:",
      "app versions already installed call it as it was. The fix is a new operation name: define the changed",
      `operation as a new one (for example ${example}), keep the released one working until no installed version`,
      "calls it, and run `ops-snapshot write` when the new one is released.",
    );
  } else {
    lines.push(`ops-snapshot: no released operation definition in ${file} changed except by addition.`);
  }
  if (diff.extended.length > 0) {
    lines.push("", "Changed by addition (allowed):");
    for (const operation of diff.extended) for (const change of operation.additions) lines.push(`  ${operation.name}: ${change}`);
  }
  if (diff.added.length > 0) {
    lines.push("", `New operations, not in the snapshot yet: ${diff.added.join(", ")}. Run \`ops-snapshot write\` when they are released.`);
  }
  return lines.join("\n");
}

// --- reading a registry module ---------------------------------------------------

function isImplementation(value: unknown): value is { definition: AnyOperation } {
  return isObject(value) && value["~ops"] === "implementation" && isOperation(value.definition);
}

function hasDefinitions(value: unknown): value is { definitions: readonly unknown[] } {
  return isObject(value) && Array.isArray(value.definitions);
}

/**
 * Every definition a registry module exports: a definition, an
 * implementation, a list of either, or a runtime (its `definitions`), under
 * any export name, the default included.
 */
export function definitionsIn(modules: readonly Record<string, unknown>[]): AnyOperation[] {
  const found = new Map<string, AnyOperation>();
  const add = (value: unknown, nested: boolean): void => {
    const definition = isOperation(value) ? value : isImplementation(value) ? value.definition : null;
    if (definition) {
      const other = found.get(definition.name);
      if (other && other !== definition) throw new Error(`@mrmeg/ops: two different definitions are named "${definition.name}"`);
      found.set(definition.name, definition);
      return;
    }
    if (nested) return;
    if (Array.isArray(value)) for (const item of value) add(item, true);
    else if (hasDefinitions(value)) for (const item of value.definitions) add(item, true);
  };
  for (const module of modules) for (const value of Object.values(module)) add(value, false);
  return [...found.values()];
}
