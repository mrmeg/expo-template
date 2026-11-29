import { integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const events = pgTable("events", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: text("owner_id").notNull(),
  title: text("title").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }).notNull(),
  capacity: integer("capacity").notNull(),
  sold: integer("sold").notNull().default(0),
  priceCents: integer("price_cents").notNull(),
  status: text("status", { enum: ["scheduled", "cancelled"] }).notNull().default("scheduled"),
  version: integer("version").notNull().default(1),
  /** Organizer-only notes: never in an operation's output. */
  internalNotes: text("internal_notes"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

export const eventPayments = pgTable("event_payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id),
  userId: text("user_id").notNull(),
  quantity: integer("quantity").notNull(),
  amountCents: integer("amount_cents").notNull(),
  chargeId: text("charge_id").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

/** The app's own tables (the package installs its own). No drizzle-kit in the fixture app. */
export const APP_DDL = [
  `create table if not exists events (
    id uuid primary key default gen_random_uuid(),
    owner_id text not null,
    title text not null,
    starts_at timestamptz not null,
    capacity integer not null check (capacity > 0),
    sold integer not null default 0 check (sold >= 0 and sold <= capacity),
    price_cents integer not null check (price_cents >= 0),
    status text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
    version integer not null default 1,
    internal_notes text,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists event_payments (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null references events(id),
    user_id text not null,
    quantity integer not null,
    amount_cents integer not null,
    charge_id text not null unique,
    created_at timestamptz not null default now()
  )`,
];
