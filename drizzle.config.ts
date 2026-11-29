/**
 * drizzle-kit: `bunx drizzle-kit generate --name <change>` writes a migration
 * under `drizzle/` from `server/db/schema.ts`. Generating needs no database.
 * Apply migrations with `bun run db:migrate` (server/db/migrate.ts), which keeps
 * its journal in the connection's own schema, not drizzle-kit's `drizzle` one.
 */
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./server/db/schema.ts",
  out: "./drizzle",
});
