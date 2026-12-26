/**
 * Run a Bun script with the repo-only `@mrmeg/source` export condition.
 *
 * Inside this monorepo the workspace packages are read from `src`: tsconfig
 * (`customConditions`), Metro and Jest all enable `@mrmeg/source`, which each
 * package's `exports` map lists first. Bun applies no custom condition unless
 * started with `--conditions`, so a script that imports `@mrmeg/ops` would
 * load `dist`, which this repo never builds. `ensureSourceCondition()`
 * re-runs the current script under the condition (once) and exits with its
 * status; call it before the first dynamic import of a workspace package.
 */
import { spawnSync } from "node:child_process";

export const SOURCE_CONDITION = "@mrmeg/source";
const FLAG = `--conditions=${SOURCE_CONDITION}`;

export function hasSourceCondition(execArgv: readonly string[] = process.execArgv): boolean {
  return execArgv.includes(FLAG);
}

/** Spawn `bun --conditions=@mrmeg/source <args>` with inherited stdio, `env` over this process's; resolves its exit status. */
export function runWithSourceCondition(args: readonly string[], env: Record<string, string> = {}): number {
  const result = spawnSync(process.execPath, [FLAG, ...args], { stdio: "inherit", env: { ...process.env, ...env } });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

/** Re-run this script under the condition unless it already has it; never returns in the parent. */
export function ensureSourceCondition(): void {
  if (hasSourceCondition()) return;
  process.exit(runWithSourceCondition(process.argv.slice(1)));
}
