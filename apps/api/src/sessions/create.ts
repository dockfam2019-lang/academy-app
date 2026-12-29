// Creates sessions. The database itself refuses a room that is already taken
// (see migrations/0001_triggers.sql). Do not look for a clash here first: two
// organizers could both see the room as free and then both save.
// Sessions are published straight away until Phase 4 adds drafts.
import type { NewSession } from "@academy/shared";

export type { NewSession };

export type CreateSessionResult =
  | { ok: true; id: string }
  | { ok: false; reason: "ROOM_OVERLAP" | "DUPLICATE_ID" };

export async function createSession(db: D1Database, s: NewSession): Promise<CreateSessionResult> {
  try {
    await db
      .prepare(
        `INSERT INTO sessions (id, event_id, title, room_id, status, starts_at, ends_at, capacity)
         VALUES (?1, ?2, ?3, ?4, 'published', ?5, ?6, ?7)`,
      )
      .bind(s.id, s.eventId, s.title, s.roomId, s.startsAt, s.endsAt, s.capacity)
      .run();
    return { ok: true, id: s.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("ROOM_OVERLAP")) return { ok: false, reason: "ROOM_OVERLAP" };
    if (message.includes("UNIQUE constraint failed: sessions.id")) {
      return { ok: false, reason: "DUPLICATE_ID" };
    }
    throw error; // unexpected: the visitor gets a plain 500, the log gets the details
  }
}
