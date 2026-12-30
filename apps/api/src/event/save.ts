// Organizer changes: saving and deleting anything in the event.
import { CATALOG, type CatalogKind, sessionInfoSchema, type SessionSave } from "@academy/shared";
import { createSession } from "../sessions/create";
import { publishSession, setCapacity } from "../registration/engine";

const UPSERT = `
INSERT INTO catalog (event_id, kind, id, sort, data)
VALUES (?1, ?2, ?3, (SELECT coalesce(max(sort), 0) + 1 FROM catalog WHERE event_id = ?1 AND kind = ?2), ?4)
ON CONFLICT (event_id, kind, id) DO UPDATE SET data = excluded.data`;

export async function saveItem(db: D1Database, eventId: string, kind: CatalogKind, id: string, data: unknown) {
  await db.prepare(UPSERT).bind(eventId, kind, id, JSON.stringify(data)).run();
}

export type SaveSessionResult =
  | { ok: true; clashes: number } // people who now have two sessions at once
  | { ok: false; reason: "BELOW_CONFIRMED" | "ALREADY_CANCELLED" | "HAS_SIGNUPS" | "ID_TAKEN" };

export async function saveSession(db: D1Database, eventId: string, id: string, input: SessionSave): Promise<SaveSessionResult> {
  const { title, status, startsAt, endsAt, capacity } = input;
  const info = sessionInfoSchema.parse(input);
  const before = await db
    .prepare("SELECT status, confirmed_count AS taken FROM sessions WHERE id = ?1 AND event_id = ?2")
    .bind(id, eventId)
    .first<{ status: string; taken: number }>();

  if (!before) {
    const made = await createSession(db, { id, eventId, title, roomId: null, startsAt, endsAt, capacity });
    // The id is in use, but not in this event: never touch another event's session.
    if (!made.ok && made.reason === "DUPLICATE_ID") return { ok: false, reason: "ID_TAKEN" };
    if (!made.ok) throw new Error(`could not create the session: ${made.reason}`);
  } else {
    // Its people may have picked something else since, so it cannot simply come back.
    if (before.status === "cancelled" && status !== "cancelled") return { ok: false, reason: "ALREADY_CANCELLED" };
    if (status === "draft" && before.taken > 0) return { ok: false, reason: "HAS_SIGNUPS" };
    const seats = await setCapacity(db, { sessionId: id, capacity });
    if (!seats.ok) return { ok: false, reason: "BELOW_CONFIRMED" };
  }

  const wanted = before && status === "published" ? before.status : status;
  await db.batch([
    db.prepare("UPDATE sessions SET title = ?2, starts_at = ?3, ends_at = ?4, status = ?5 WHERE id = ?1")
      .bind(id, title, startsAt, endsAt, wanted),
    db.prepare(UPSERT).bind(eventId, "session", id, JSON.stringify(info)),
  ]);
  if (status === "published") await publishSession(db, { sessionId: id });

  // Moving a session keeps everyone's seat. Tell the organizer who it hurts.
  const clash = await db
    .prepare(
      `SELECT COUNT(DISTINCT mine.user_id) AS n FROM registrations mine
       JOIN sessions s ON s.id = mine.session_id AND s.status <> 'cancelled'
       JOIN registrations other ON other.user_id = mine.user_id AND other.status = 'confirmed' AND other.session_id <> s.id
       JOIN sessions x ON x.id = other.session_id AND x.status <> 'cancelled'
        AND x.starts_at < s.ends_at AND s.starts_at < x.ends_at
       WHERE mine.session_id = ?1 AND mine.status = 'confirmed'`,
    )
    .bind(id)
    .first<{ n: number }>();
  return { ok: true, clashes: clash?.n ?? 0 };
}

// Which session documents mention an item, so it cannot be deleted from under them.
const USED_BY: Partial<Record<CatalogKind, string>> = {
  venue: "json_extract(data, '$.venueId') = ?2",
  type: "json_extract(data, '$.typeId') = ?2",
  person: "EXISTS (SELECT 1 FROM json_each(data, '$.people') p WHERE json_extract(p.value, '$.id') = ?2)",
};

export async function deleteItem(db: D1Database, eventId: string, kind: CatalogKind, id: string): Promise<"OK" | "IN_USE"> {
  const used = USED_BY[kind];
  if (used) {
    const row = await db.prepare(`SELECT 1 FROM catalog WHERE event_id = ?1 AND kind = 'session' AND ${used} LIMIT 1`).bind(eventId, id).first();
    if (row) return "IN_USE";
  }
  if (kind === "session") {
    // Anyone who ever signed up stays on record: cancel the session instead.
    const row = await db.prepare("SELECT 1 FROM registrations WHERE session_id = ?1 LIMIT 1").bind(id).first();
    if (row) return "IN_USE";
    await db.prepare("DELETE FROM sessions WHERE id = ?1 AND event_id = ?2").bind(id, eventId).run();
  }
  await db.prepare("DELETE FROM catalog WHERE event_id = ?1 AND kind = ?2 AND id = ?3").bind(eventId, kind, id).run();
  return "OK";
}

export const parseItem = (kind: CatalogKind, body: unknown) => CATALOG[kind].safeParse(body);
