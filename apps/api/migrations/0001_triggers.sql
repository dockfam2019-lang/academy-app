-- Rules the database enforces by itself, whatever code is running.
-- Keep BEGIN and END in capitals, and do not use CASE inside a trigger:
-- the deployed database can misread the file otherwise.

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
