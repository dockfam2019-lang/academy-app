// Shared helpers for the tests that race for seats and rooms.
import { expect } from "vitest";

export type NewSession = {
  id: string;
  title: string;
  eventId: string;
  roomId: string | null;
  startsAt: number;
  endsAt: number;
  capacity: number;
};

/** Adds a session and returns its id. Without a roomId it cannot clash with another session. */
export async function makeSession(db: D1Database, overrides: Partial<NewSession> = {}) {
  const s: NewSession = {
    id: `test-${crypto.randomUUID()}`,
    title: "Test session",
    eventId: "test-event",
    roomId: null,
    startsAt: 1000,
    endsAt: 2000,
    capacity: 30,
    ...overrides,
  };
  await db
    .prepare(
      `INSERT INTO sessions (id, event_id, title, room_id, starts_at, ends_at, capacity)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
    )
    .bind(s.id, s.eventId, s.title, s.roomId, s.startsAt, s.endsAt, s.capacity)
    .run();
  return s.id;
}

/** Counts the real rows in the database, not what the code said it did. */
export async function countRows(db: D1Database, sessionId: string) {
  const row = await db
    .prepare(
      `SELECT s.confirmed_count AS counter,
              COUNT(CASE WHEN r.status = 'confirmed' THEN 1 END) AS confirmed,
              COUNT(CASE WHEN r.status = 'waitlisted' THEN 1 END) AS waitlisted
       FROM sessions s LEFT JOIN registrations r ON r.session_id = s.id
       WHERE s.id = ?1 GROUP BY s.id`,
    )
    .bind(sessionId)
    .first<{ counter: number; confirmed: number; waitlisted: number }>();
  if (!row) throw new Error(`no session ${sessionId}`);
  return row;
}

/** Fails if any of the rules that must always hold is broken for these sessions. */
export async function assertInvariants(db: D1Database, sessionIds: string[]): Promise<void> {
  const ids = JSON.stringify(sessionIds); // one value, however many sessions there are

  // The seat counter equals the real number of seats taken, and is within capacity.
  const { results: sessions } = await db
    .prepare(
      `SELECT s.id, s.capacity, s.confirmed_count AS counter,
              (SELECT COUNT(*) FROM registrations r
               WHERE r.session_id = s.id AND r.status = 'confirmed') AS confirmed
       FROM sessions s WHERE s.id IN (SELECT value FROM json_each(?1))`,
    )
    .bind(ids)
    .all<{ id: string; capacity: number; counter: number; confirmed: number }>();
  expect(sessions, "every session exists").toHaveLength(new Set(sessionIds).size);
  for (const s of sessions) {
    expect(s.counter, `${s.id}: counter equals confirmed rows`).toBe(s.confirmed);
    expect(s.confirmed, `${s.id}: within capacity`).toBeLessThanOrEqual(s.capacity);
  }

  // Nobody is signed up twice for one session.
  const { results: duplicates } = await db
    .prepare(
      `SELECT session_id, user_id, COUNT(*) AS n FROM registrations
       WHERE status <> 'cancelled' AND session_id IN (SELECT value FROM json_each(?1))
       GROUP BY session_id, user_id HAVING n > 1`,
    )
    .bind(ids)
    .all();
  expect(duplicates, "no duplicate active rows").toEqual([]);

  // Nobody has a seat in two sessions that overlap in time.
  const { results: clashes } = await db
    .prepare(
      `SELECT a.user_id, a.session_id AS one, b.session_id AS other
       FROM registrations a
       JOIN registrations b ON b.user_id = a.user_id AND b.session_id <> a.session_id
       JOIN sessions x ON x.id = a.session_id
       JOIN sessions y ON y.id = b.session_id
       WHERE a.status = 'confirmed' AND b.status = 'confirmed'
         AND x.status <> 'cancelled' AND y.status <> 'cancelled'
         AND x.starts_at < y.ends_at AND y.starts_at < x.ends_at
         AND a.session_id IN (SELECT value FROM json_each(?1))`,
    )
    .bind(ids)
    .all();
  expect(clashes, "nobody confirmed in two overlapping sessions").toEqual([]);
}
