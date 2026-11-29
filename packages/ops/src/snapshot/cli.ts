/**
 * `ops-snapshot`: write a snapshot of a registry's operation definitions, or
 * check the registry against a released snapshot. The file system and module
 * loading come in through `io`, so this runs (and is tested) anywhere; the
 * bin (`bin.ts`) supplies Node's.
 */
import { definitionsIn, diffSnapshots, formatDiff, parseSnapshot, serializeSnapshot, snapshotOf, type Snapshot } from "./index";

export interface SnapshotIo {
  /** An absolute path for a path the user typed (relative to their working directory). */
  resolve(path: string): string;
  /** The file's text; rejects when it does not exist. */
  readFile(path: string): Promise<string>;
  writeFile(path: string, text: string): Promise<void>;
  /** Import a module (TypeScript too, under Bun) and return its exports. */
  load(path: string): Promise<Record<string, unknown>>;
  out(text: string): void;
  err(text: string): void;
}

export const USAGE = [
  "Usage: ops-snapshot write --registry <module> [--registry <module> ...] --out <file>",
  "       ops-snapshot check --registry <module> [--registry <module> ...] --snapshot <file>",
  "",
  "A registry module exports operation definitions (or implementations, lists of",
  "either, or a runtime). `write` records each non-internal definition's name, kind,",
  "access, surfaces, error codes, and input and output JSON Schema. `check` fails when",
  "a definition in the snapshot changed in any way but a new optional input field, a",
  "new output field, a new error code or a new surface, or is gone.",
].join("\n");

/** Exit codes: 0 done (or the check passed), 1 the check found a breaking change, 2 a usage or loading error. */
export async function runCli(argv: readonly string[], io: SnapshotIo): Promise<number> {
  const [command, ...rest] = argv;
  if (command === "--help" || command === "-h" || command === "help") {
    io.out(USAGE);
    return 0;
  }
  if (command !== "write" && command !== "check") {
    io.err(command ? `ops-snapshot: unknown command "${command}"` : "ops-snapshot: name a command");
    io.err(USAGE);
    return 2;
  }
  const fileFlag = command === "write" ? "--out" : "--snapshot";
  const registries: string[] = [];
  let file: string | null = null;
  for (let index = 0; index < rest.length; index++) {
    const flag = rest[index];
    const value = rest[index + 1];
    if ((flag === "--registry" || flag === fileFlag) && value && !value.startsWith("--")) {
      if (flag === "--registry") registries.push(value);
      else file = value;
      index += 1;
      continue;
    }
    io.err(`ops-snapshot: unexpected argument "${flag}"`);
    io.err(USAGE);
    return 2;
  }
  if (registries.length === 0 || file === null) {
    io.err(`ops-snapshot ${command}: --registry and ${fileFlag} are both required`);
    io.err(USAGE);
    return 2;
  }

  let current: Snapshot;
  try {
    const modules: Record<string, unknown>[] = [];
    for (const registry of registries) modules.push(await io.load(io.resolve(registry)));
    const definitions = definitionsIn(modules);
    if (definitions.length === 0) {
      io.err(`ops-snapshot: ${registries.join(", ")} exports no operation definitions. Export them (or their implementations, or the runtime).`);
      return 2;
    }
    current = snapshotOf(definitions);
  } catch (error) {
    io.err(`ops-snapshot: could not read the registry: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }

  const path = io.resolve(file);
  if (command === "write") {
    await io.writeFile(path, serializeSnapshot(current));
    const count = Object.keys(current.operations).length;
    io.out(`ops-snapshot: wrote ${count} operation definition${count === 1 ? "" : "s"} to ${file}`);
    return 0;
  }

  let text: string;
  try {
    text = await io.readFile(path);
  } catch {
    io.err(`ops-snapshot: there is no snapshot at ${file}. Write one with ops-snapshot write when the operations are released.`);
    return 2;
  }
  let released: Snapshot;
  try {
    released = parseSnapshot(text);
  } catch (error) {
    io.err(`ops-snapshot: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }
  const diff = diffSnapshots(released, current);
  const report = formatDiff(diff, file);
  if (diff.broken.length > 0) {
    io.err(report);
    return 1;
  }
  io.out(report);
  return 0;
}
