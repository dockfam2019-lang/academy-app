// The database tables. After changing this file, run:
//   npx drizzle-kit generate --name what_changed
// Warning: if the generated SQL contains "__new_", Drizzle is rebuilding a table,
// and that silently drops the triggers. See 0002_session_rules.sql for how to do
// it safely. test/schema-guard.test.ts fails if a trigger goes missing.
import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text, unique, uniqueIndex } from "drizzle-orm/sqlite-core";

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey().notNull(),
    eventId: text("event_id").notNull(),
    title: text("title").notNull(),
    roomId: text("room_id"),
    // Starts as a draft, so forgetting to set it never opens signups by accident.
    status: text("status", { enum: ["draft", "published", "cancelled"] }).notNull().default("draft"),
    startsAt: integer("starts_at").notNull(), // milliseconds since 1970, UTC
    endsAt: integer("ends_at").notNull(),
    capacity: integer("capacity").notNull(),
    // Kept up to date by triggers. Never change it by hand.
    confirmedCount: integer("confirmed_count").notNull().default(0),
  },
  (t) => [
    check("session_status", sql`status IN ('draft','published','cancelled')`),
    check("whole_seats", sql`typeof(capacity) = 'integer' AND capacity >= 1`),
    check("session_times", sql`starts_at < ends_at`),
    // The last line of defence: the database itself refuses one seat too many.
    check("not_overbooked", sql`confirmed_count BETWEEN 0 AND capacity`),
    index("sessions_room").on(t.roomId, t.startsAt),
  ],
);

export const registrations = sqliteTable(
  "registrations",
  {
    // Goes up by one per signup, so it is the true first-come-first-served order.
    seq: integer("seq").primaryKey({ autoIncrement: true }),
    id: text("id").notNull().unique(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id),
    userId: text("user_id").notNull(),
    status: text("status", { enum: ["confirmed", "waitlisted", "cancelled"] }).notNull(),
    createdAt: integer("created_at").notNull(),
    promotedAt: integer("promoted_at"),
    cancelledAt: integer("cancelled_at"),
    lastOpId: text("last_op_id"),
  },
  (t) => [
    check("registration_status", sql`status IN ('confirmed','waitlisted','cancelled')`),
    // One active registration per person per session.
    uniqueIndex("one_active_reg").on(t.sessionId, t.userId).where(sql`status <> 'cancelled'`),
    index("reg_user").on(t.userId, t.status),
    index("reg_queue").on(t.sessionId, t.status, t.seq),
  ],
);

// Messages to send later (for example "you got a seat"). Written in the same
// batch as the seat change, so the two can never disagree.
export const outbox = sqliteTable(
  "outbox",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    kind: text("kind").notNull(),
    registrationId: text("registration_id").notNull(),
    opId: text("op_id").notNull(),
  },
  (t) => [unique("outbox_once").on(t.kind, t.registrationId, t.opId)],
);

// Everything about an event that is not a seat: its name, types, venues, people,
// sponsors, and the description and speakers of each session. One JSON document
// per item. Its shape is checked by CATALOG in packages/shared before saving.
export const catalog = sqliteTable(
  "catalog",
  {
    eventId: text("event_id").notNull(),
    kind: text("kind").notNull(),
    id: text("id").notNull(),
    sort: integer("sort").notNull().default(0),
    data: text("data").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.kind, t.id] }),
    check("catalog_json", sql`json_valid(data)`),
  ],
);

// People who may edit the event. Each one has a private link with a key in it.
// Only a fingerprint (SHA-256) of the key is stored, so the link cannot be
// worked out from the database. Made and revoked by scripts/teacher.mjs.
export const organizers = sqliteTable("organizers", {
  id: text("id").primaryKey().notNull(),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  createdAt: integer("created_at").notNull(), // milliseconds since 1970, UTC
  revokedAt: integer("revoked_at"), // null: the link still works
});
