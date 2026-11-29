/**
 * An adapter with the flags and settings tables in memory, for the suites
 * that need no database: it answers the package's own `ops_flags` and
 * `ops_settings` SQL and returns no rows for everything else. It counts the
 * transactions it opens. The `*.db.test.ts` suites run the same SQL on Postgres.
 */
import type { OpsAdapter, TxMode } from "../src/server/index";

export interface FakeFlag {
  name: string;
  mode: "on" | "off" | "percent" | "users";
  percent?: number;
  userIds?: string[];
}

export function fakeTables(initial: { flags?: FakeFlag[]; settings?: Record<string, unknown> } = {}) {
  const flags = new Map((initial.flags ?? []).map((flag) => [flag.name, flag]));
  const settings = new Map(Object.entries(initial.settings ?? {}));
  const transactions: TxMode[] = [];
  const row = (flag: FakeFlag) => ({
    name: flag.name,
    mode: flag.mode,
    percent: flag.percent ?? 0,
    user_ids: JSON.stringify(flag.userIds ?? []),
    updated_at: 0,
  });
  const adapter: OpsAdapter<null> = {
    async transaction(mode, fn) {
      transactions.push(mode);
      return fn({
        db: null,
        query: async <Row>(text: string, params: readonly unknown[] = []) => {
          let rows: unknown[] = [];
          if (/from "ops_settings" where key in/.test(text)) {
            const keys = JSON.parse(String(params[0])) as string[];
            rows = keys.filter((key) => settings.has(key)).map((key) => ({ key, value: JSON.stringify(settings.get(key)) }));
          } else if (/insert into "ops_settings"/.test(text)) {
            settings.set(String(params[0]), JSON.parse(String(params[1])));
          } else if (/from "ops_flags" where name = \$1/.test(text)) {
            const flag = flags.get(String(params[0]));
            rows = flag ? [row(flag)] : [];
          } else if (/from "ops_flags" order by name/.test(text)) {
            rows = [...flags.values()].sort((a, b) => a.name.localeCompare(b.name)).map(row);
          }
          return rows as Row[];
        },
      });
    },
  };
  return { adapter, flags, settings, transactions };
}
