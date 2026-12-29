// The registration engine: the only code that writes registrations, and the only
// code that may publish an existing session or change its number of seats.
//
// Why raw SQL? Many people can press "Sign up" in the same second. If we first
// counted the seats and then saved the signup, two people could both see the
// last seat as free. Here one SQL statement checks and saves in a single step,
// and the database runs those statements one at a time.
import { capacitySchema } from "@academy/shared";

export type RegStatus = "confirmed" | "waitlisted";

export type SignupResult =
  | { outcome: "created" | "existing"; registrationId: string; status: RegStatus }
  | { outcome: "refused"; reason: "SCHEDULE_CONFLICT" | "NOT_OPEN" | "CANCELLED" | "NOT_FOUND" };

type RegRow = { id: string; status: RegStatus };

// Save a new registration. ?1 new id, ?2 session, ?3 user, ?4 time now.
// - Seat free: "confirmed". Session full: "waitlisted".
// - Saves nothing if the session does not exist or is not published.
// - Saves nothing if a seat is free but the person already has a confirmed seat
//   in another session at an overlapping time.
// - Saves nothing if the person is already signed up (ON CONFLICT ... DO NOTHING).
// RETURNING hands back the new row, or no row if nothing was saved.
const INSERT_REGISTRATION = `
INSERT INTO registrations (id, session_id, user_id, status, created_at)
SELECT ?1, s.id, ?3,
       CASE WHEN s.confirmed_count < s.capacity THEN 'confirmed' ELSE 'waitlisted' END, ?4
FROM sessions s
WHERE s.id = ?2 AND s.status = 'published'
  AND (s.confirmed_count >= s.capacity OR NOT EXISTS (
    SELECT 1 FROM registrations r JOIN sessions x ON x.id = r.session_id
    WHERE r.user_id = ?3 AND r.status = 'confirmed' AND x.id <> s.id AND x.status <> 'cancelled'
      AND x.starts_at < s.ends_at AND s.starts_at < x.ends_at))
ON CONFLICT (session_id, user_id) WHERE status <> 'cancelled' DO NOTHING
RETURNING id, status`;

// Read the person's active registration for this session, new or old.
// ?1 session, ?2 user.
const SELECT_ACTIVE_REGISTRATION = `
SELECT id, status FROM registrations
WHERE session_id = ?1 AND user_id = ?2 AND status <> 'cancelled'`;

// Look up the session, only to explain why a signup was refused. ?1 session.
const SELECT_SESSION_STATUS = `SELECT status FROM sessions WHERE id = ?1`;

/** Sign a person up. Safe to call twice: the second call returns the same registration. */
export async function signup(
  db: D1Database,
  input: { sessionId: string; userId: string },
): Promise<SignupResult> {
  const { sessionId, userId } = input;

  // batch() runs all three together: all or nothing, with nobody in between. So
  // the reason for a refusal describes the same moment as the refusal itself.
  const [inserted, active, found] = await db.batch<RegRow | { status: string }>([
    db.prepare(INSERT_REGISTRATION).bind(crypto.randomUUID(), sessionId, userId, Date.now()),
    db.prepare(SELECT_ACTIVE_REGISTRATION).bind(sessionId, userId),
    db.prepare(SELECT_SESSION_STATUS).bind(sessionId),
  ]);

  // The insert returned a row: this is a new registration.
  const created = inserted?.results[0] as RegRow | undefined;
  if (created) return { outcome: "created", registrationId: created.id, status: created.status };

  // A cancelled session has no seats any more, not even for people who had one.
  const session = found?.results[0];
  if (session?.status === "cancelled") return { outcome: "refused", reason: "CANCELLED" };

  // Nothing new, but a registration exists: a double tap or a retry.
  const existing = active?.results[0] as RegRow | undefined;
  if (existing) {
    return { outcome: "existing", registrationId: existing.id, status: existing.status };
  }

  // Neither: the signup was refused. Say why.
  if (!session) return { outcome: "refused", reason: "NOT_FOUND" };
  if (session.status !== "published") return { outcome: "refused", reason: "NOT_OPEN" };
  return { outcome: "refused", reason: "SCHEDULE_CONFLICT" };
}

// Cancel a person's active registration. ?1 session, ?2 user, ?3 time now, ?4 operation id.
// Returns a row only if there was something to cancel, so a repeat does nothing.
// If they had a seat, a trigger lowers the session's seat count straight away.
const CANCEL_REGISTRATION = `
UPDATE registrations SET status = 'cancelled', cancelled_at = ?3, last_op_id = ?4
WHERE session_id = ?1 AND user_id = ?2 AND status <> 'cancelled'
RETURNING id`;

// Give the free seats to the people waiting. ?1 session, ?2 time now, ?3 operation id.
// - Whoever has waited longest goes first (lowest seq).
// - Skips anyone who has a confirmed seat in another session at an overlapping
//   time. They stay on the waitlist and keep their place in line.
// - LIMIT is the number of free seats. Keep the max(0, ...): SQLite reads a
//   negative limit as "no limit", which would promote the whole waitlist.
//   coalesce(..., 0) covers an unknown session, where an empty limit is an error.
const FILL_FREE_SEATS = `
UPDATE registrations SET status = 'confirmed', promoted_at = ?2, last_op_id = ?3
WHERE seq IN (
  SELECT w.seq FROM registrations w JOIN sessions s ON s.id = w.session_id
  WHERE w.session_id = ?1 AND w.status = 'waitlisted' AND s.status = 'published'
    AND NOT EXISTS (
      SELECT 1 FROM registrations r JOIN sessions x ON x.id = r.session_id
      WHERE r.user_id = w.user_id AND r.status = 'confirmed' AND x.id <> s.id
        AND x.status <> 'cancelled'
        AND x.starts_at < s.ends_at AND s.starts_at < x.ends_at)
  ORDER BY w.seq
  LIMIT coalesce((SELECT max(0, capacity - confirmed_count) FROM sessions WHERE id = ?1), 0))
RETURNING id, user_id`;

// Write down each promotion from this operation, so a later phase can send a
// notice for it. ?1 session, ?2 operation id. In queue order, like the seats.
const RECORD_PROMOTIONS = `
INSERT INTO outbox (kind, registration_id, op_id)
SELECT 'promoted', id, ?2 FROM registrations
WHERE session_id = ?1 AND last_op_id = ?2 AND status = 'confirmed'
ORDER BY seq`;

/** The two statements that hand out free seats. Always run them inside a batch. */
function fillStatements(db: D1Database, sessionId: string, now: number, opId: string) {
  return [
    db.prepare(FILL_FREE_SEATS).bind(sessionId, now, opId),
    db.prepare(RECORD_PROMOTIONS).bind(sessionId, opId),
  ] as const;
}

/**
 * Cancel a person's seat or place in line, and give a freed seat to the next
 * eligible person. Safe to call twice. promotedUserIds is in no particular
 * order; the outbox has the queue order.
 */
export async function cancel(
  db: D1Database,
  input: { sessionId: string; userId: string },
): Promise<{ cancelled: boolean; promotedUserIds: string[] }> {
  const { sessionId, userId } = input;
  const now = Date.now();
  const opId = crypto.randomUUID(); // marks every row this one call changes

  // All three together, so nobody can take the freed seat in between.
  const [cancelled, promoted] = await db.batch<{ id: string; user_id: string }>([
    db.prepare(CANCEL_REGISTRATION).bind(sessionId, userId, now, opId),
    ...fillStatements(db, sessionId, now, opId),
  ]);

  return {
    cancelled: (cancelled?.results.length ?? 0) > 0,
    promotedUserIds: promoted?.results.map((row) => row.user_id) ?? [],
  };
}

// Change the number of seats. ?1 session, ?2 new capacity. The not_overbooked
// rule on the table refuses a number below the seats already taken.
const UPDATE_CAPACITY = `UPDATE sessions SET capacity = ?2 WHERE id = ?1 RETURNING id`;

/** Change how many seats a session has. New seats go to the people waiting. */
export async function setCapacity(
  db: D1Database,
  input: { sessionId: string; capacity: number },
): Promise<
  | { ok: true; promotedUserIds: string[] }
  | { ok: false; reason: "INVALID_CAPACITY" | "BELOW_CONFIRMED" | "NOT_FOUND" }
> {
  const { sessionId, capacity } = input;
  if (!capacitySchema.safeParse(capacity).success) return { ok: false, reason: "INVALID_CAPACITY" };
  try {
    // If the first statement is refused, the whole batch is undone.
    const [updated, promoted] = await db.batch<{ id: string; user_id: string }>([
      db.prepare(UPDATE_CAPACITY).bind(sessionId, capacity),
      ...fillStatements(db, sessionId, Date.now(), crypto.randomUUID()),
    ]);
    if (!updated?.results.length) return { ok: false, reason: "NOT_FOUND" };
    return { ok: true, promotedUserIds: promoted?.results.map((row) => row.user_id) ?? [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("not_overbooked")) return { ok: false, reason: "BELOW_CONFIRMED" };
    throw error; // unexpected: do not hide it
  }
}

// Open a session for signups. ?1 session. A cancelled session stays cancelled:
// its people may have taken seats at the same time elsewhere since.
const PUBLISH_SESSION = `
UPDATE sessions SET status = 'published' WHERE id = ?1 AND status <> 'cancelled' RETURNING id`;

/**
 * Publish a session. Seats that came free while it was a draft go to the people
 * already waiting, before anyone new can sign up. Safe to call twice.
 */
export async function publishSession(
  db: D1Database,
  input: { sessionId: string },
): Promise<
  { ok: true; promotedUserIds: string[] } | { ok: false; reason: "CANCELLED" | "NOT_FOUND" }
> {
  const { sessionId } = input;
  const [published, promoted, , found] = await db.batch<{ id: string; user_id: string }>([
    db.prepare(PUBLISH_SESSION).bind(sessionId),
    ...fillStatements(db, sessionId, Date.now(), crypto.randomUUID()),
    db.prepare(SELECT_SESSION_STATUS).bind(sessionId),
  ]);
  if (!published?.results.length) {
    return { ok: false, reason: found?.results.length ? "CANCELLED" : "NOT_FOUND" };
  }
  return { ok: true, promotedUserIds: promoted?.results.map((row) => row.user_id) ?? [] };
}
