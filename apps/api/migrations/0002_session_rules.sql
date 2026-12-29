-- Rules for a session's status and seats, and for registrations that are
-- deleted or moved. Keep BEGIN and END in capitals, and no CASE in a trigger.
--
-- SQLite can only add a CHECK or change a default by building the table again.
-- registrations points at sessions, so the check on that link has to wait until
-- the end of the migration. If a registration then points at nothing, the whole
-- migration fails and is undone.
PRAGMA defer_foreign_keys = ON;
--> statement-breakpoint
-- These four name the sessions table, so they must go first. They come back below.
DROP TRIGGER room_overlap_insert;
--> statement-breakpoint
DROP TRIGGER room_overlap_update;
--> statement-breakpoint
DROP TRIGGER reg_count_insert;
--> statement-breakpoint
DROP TRIGGER reg_count_update;
--> statement-breakpoint
-- Copy the rows out, build the table again under its own name, copy them back.
-- Drizzle's usual way (build __new_sessions, then rename it) fails here as soon
-- as there are registrations: SQLite only clears the "points at nothing" marks
-- when rows are put into a table that is really called sessions.
CREATE TABLE `sessions_copy` AS SELECT * FROM `sessions`;
--> statement-breakpoint
DROP TABLE `sessions`;
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`title` text NOT NULL,
	`room_id` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`capacity` integer NOT NULL,
	`confirmed_count` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "session_status" CHECK(status IN ('draft','published','cancelled')),
	CONSTRAINT "whole_seats" CHECK(typeof(capacity) = 'integer' AND capacity >= 1),
	CONSTRAINT "session_times" CHECK(starts_at < ends_at),
	CONSTRAINT "not_overbooked" CHECK(confirmed_count BETWEEN 0 AND capacity)
);
--> statement-breakpoint
INSERT INTO `sessions` (id, event_id, title, room_id, status, starts_at, ends_at, capacity, confirmed_count)
SELECT id, event_id, title, room_id, status, starts_at, ends_at, capacity, confirmed_count FROM `sessions_copy`;
--> statement-breakpoint
DROP TABLE `sessions_copy`;
--> statement-breakpoint
CREATE INDEX `sessions_room` ON `sessions` (`room_id`,`starts_at`);
--> statement-breakpoint
-- The four triggers from 0001_triggers.sql, unchanged.
-- Two sessions cannot use the same room at overlapping times.
-- Back-to-back sessions are fine.
CREATE TRIGGER room_overlap_insert BEFORE INSERT ON sessions
WHEN NEW.room_id IS NOT NULL AND NEW.status <> 'cancelled'
BEGIN
  SELECT RAISE(ABORT, 'ROOM_OVERLAP') WHERE EXISTS (
    SELECT 1 FROM sessions o
    WHERE o.room_id = NEW.room_id AND o.status <> 'cancelled' AND o.id <> NEW.id
      AND o.starts_at < NEW.ends_at AND NEW.starts_at < o.ends_at);
END;
--> statement-breakpoint
-- The same rule when a session is moved, retimed or brought back.
CREATE TRIGGER room_overlap_update BEFORE UPDATE OF room_id, starts_at, ends_at, status ON sessions
WHEN NEW.room_id IS NOT NULL AND NEW.status <> 'cancelled'
BEGIN
  SELECT RAISE(ABORT, 'ROOM_OVERLAP') WHERE EXISTS (
    SELECT 1 FROM sessions o
    WHERE o.room_id = NEW.room_id AND o.status <> 'cancelled' AND o.id <> NEW.id
      AND o.starts_at < NEW.ends_at AND NEW.starts_at < o.ends_at);
END;
--> statement-breakpoint
-- Count a seat when someone signs up and gets one.
CREATE TRIGGER reg_count_insert AFTER INSERT ON registrations
WHEN NEW.status = 'confirmed'
BEGIN
  UPDATE sessions SET confirmed_count = confirmed_count + 1 WHERE id = NEW.session_id;
END;
--> statement-breakpoint
-- Adjust the count when a registration gains or loses its seat.
CREATE TRIGGER reg_count_update AFTER UPDATE OF status ON registrations
WHEN OLD.status <> NEW.status
BEGIN
  UPDATE sessions
  SET confirmed_count = confirmed_count + (NEW.status = 'confirmed') - (OLD.status = 'confirmed')
  WHERE id = NEW.session_id;
END;
--> statement-breakpoint
-- New: give the seat back when a registration is deleted. This only corrects the
-- count. To offer the seat to the next person, cancel through the engine first.
CREATE TRIGGER reg_count_delete AFTER DELETE ON registrations
WHEN OLD.status = 'confirmed'
BEGIN
  UPDATE sessions SET confirmed_count = confirmed_count - 1 WHERE id = OLD.session_id;
END;
--> statement-breakpoint
-- New: a registration belongs to one session for good. Moving it would skip the
-- seat count, the waitlist and the time conflict rule. Cancel and sign up instead.
CREATE TRIGGER reg_session_fixed BEFORE UPDATE OF session_id ON registrations
WHEN NEW.session_id <> OLD.session_id
BEGIN
  SELECT RAISE(ABORT, 'SESSION_ID_FIXED');
END;
