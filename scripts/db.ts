#!/usr/bin/env bun
/**
 * The app's database chores, against `DATABASE_URL`:
 *
 *   bun run db:migrate   apply drizzle/ migrations (server/db/migrate.ts) in the connection's schema
 *   bun run db:install   create or upgrade the tables of @mrmeg/ops (ops_*), @mrmeg/expo-analytics (analytics_*) and @mrmeg/expo-platform (platform_*)
 *
 * Both are idempotent. Run them after `bun run db:local` for a scratch cluster,
 * or with a deployment's `DATABASE_URL` (one schema and one login role per app:
 * the role's search_path decides where every table goes). Bun loads `.env`.
 */
import { ensureSourceCondition } from "./lib/sourceCondition";

type Command = "migrate" | "install";

function usage(): never {
  console.error("usage: bun scripts/db.ts migrate|install   (bun run db:migrate, bun run db:install)");
  process.exit(2);
}

async function main(): Promise<void> {
  const command = process.argv[2] as Command | undefined;
  if (command !== "migrate" && command !== "install") usage();

  // `install` comes from workspace packages, read from src in this repo.
  ensureSourceCondition();

  const { connectDatabase, databaseUrl } = await import("../server/db/client");
  const url = databaseUrl();
  if (!url) {
    console.error(`db:${command}: DATABASE_URL is not set. \`bun run db:local\` starts a scratch Postgres and prints one.`);
    process.exit(1);
  }

  const database = connectDatabase(url, { max: 1 });
  try {
    if (command === "migrate") {
      const { migrate } = await import("../server/db/migrate");
      const result = await migrate(database.client);
      console.log(
        `db:migrate: ${result.applied} applied, ${result.skipped} already applied, in schema "${result.schema}"`,
      );
    } else {
      const [{ sql }, { fromDrizzle, install }] = await Promise.all([import("drizzle-orm"), import("@mrmeg/ops/server")]);
      const result = await install(fromDrizzle(database.db, { sql }));
      console.log(
        `db:install: @mrmeg/ops tables at version ${result.version} (applied now: ${result.applied.length ? result.applied.join(", ") : "none"})`,
      );
      const { install: installPush } = await import("@mrmeg/expo-platform/push/server");
      const push = await installPush(fromDrizzle(database.db, { sql }));
      console.log(
        `db:install: @mrmeg/expo-platform tables at version ${push.version} (applied now: ${push.applied.length ? push.applied.join(", ") : "none"})`,
      );
      const { createAppAnalytics } = await import("../server/analytics/server");
      const analytics = await createAppAnalytics(database).install();
      console.log(
        `db:install: @mrmeg/expo-analytics tables at version ${analytics.version} (applied now: ${analytics.applied.length ? analytics.applied.join(", ") : "none"})`,
      );
    }
  } finally {
    await database.client.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
