// The registration engine: the only code that writes registrations.
//
// Why raw SQL? Many people can press "Sign up" in the same second. If we first
// counted the seats and then saved the signup, two people could both see the
// last seat as free. Here one SQL statement checks and saves in a single step,
// and the database runs those statements one at a time.

export type RegStatus = "confirmed" | "waitlisted";

export type SignupResult =
  | { outcome: "created" | "existing"; registrationId: string; status: RegStatus }
  | { outcome: "refused"; reason: "SCHEDULE_CONFLICT" | "NOT_OPEN" | "NOT_FOUND" };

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

  // batch() runs both statements together: all or nothing, with nobody in between.
  const [inserted, active] = await db.batch<RegRow>([
    db.prepare(INSERT_REGISTRATION).bind(crypto.randomUUID(), sessionId, userId, Date.now()),
    db.prepare(SELECT_ACTIVE_REGISTRATION).bind(sessionId, userId),
  ]);

  // The insert returned a row: this is a new registration.
  const created = inserted?.results[0];
  if (created) return { outcome: "created", registrationId: created.id, status: created.status };

  // Nothing new, but a registration exists: a double tap or a retry.
  const existing = active?.results[0];
  if (existing) {
    return { outcome: "existing", registrationId: existing.id, status: existing.status };
  }

  // Neither: the signup was refused. Find out why.
  const session = await db
    .prepare(SELECT_SESSION_STATUS)
    .bind(sessionId)
    .first<{ status: string }>();
  if (!session) return { outcome: "refused", reason: "NOT_FOUND" };
  if (session.status !== "published") return { outcome: "refused", reason: "NOT_OPEN" };
  return { outcome: "refused", reason: "SCHEDULE_CONFLICT" };
}
