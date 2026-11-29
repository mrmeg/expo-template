import { pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const eventFavorites = pgTable(
  "event_favorites",
  {
    userId: text("user_id").notNull(),
    eventId: uuid("event_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.eventId] })],
);

export const FAVORITES_DDL = `create table if not exists event_favorites (
  user_id text not null,
  event_id uuid not null references events(id),
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
)`;
