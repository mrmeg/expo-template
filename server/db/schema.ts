/**
 * The app's own tables, for Drizzle. `drizzle-kit generate` (see
 * `drizzle.config.ts`) turns changes here into a migration under `drizzle/`;
 * `bun run db:migrate` applies them. The `ops_*` tables are the package's,
 * created by `bun run db:install`, and are not declared here.
 *
 * Tables are unqualified on purpose: every statement lands in the connection's
 * `search_path`, so one app keeps one schema (and the database suites each get
 * a throwaway one).
 */
import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/** The Tasks demo (`core/tasks/operations.ts`): one person's to-do list. */
export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** `ctx.identity.subject`: the verified user id, as text. */
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    /** Null while the task is open. */
    doneAt: timestamp("done_at", { withTimezone: true, mode: "date" }),
    /** Bumped by every change; the undo guard compares it. */
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [index("tasks_owner_created_idx").on(table.ownerId, table.createdAt)],
);

export type TaskRow = typeof tasks.$inferSelect;
