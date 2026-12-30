// Reads the whole event in one go. The page does its filtering and searching
// itself, so one answer serves every screen.
import { CATALOG, type EventSession, type EventView } from "@academy/shared";
import type { RegStatus } from "../registration/engine";

type Row = { kind: keyof typeof CATALOG; id: string; data: string };
type SessionRow = Omit<EventSession, "me" | keyof typeof CATALOG.session.shape> & {
  myStatus: RegStatus | null;
  waitlistPosition: number | null;
};

const NO_INFO = {
  description: "", venueId: null, typeId: null, subtype: "", audience: [], subject: [], people: [],
  limited: true, pinned: false, ticket: false,
};

/** The event on show: the one with the lowest number in "sort". */
export async function currentEventId(db: D1Database) {
  const row = await db.prepare("SELECT event_id AS id FROM catalog WHERE kind = 'event' ORDER BY sort, id LIMIT 1").first<{ id: string }>();
  return row?.id ?? null;
}

/** True for an event that only organizers may see. */
export async function isHidden(db: D1Database, eventId: string) {
  const row = await db.prepare("SELECT json_extract(data, '$.published') = 0 AS hidden FROM catalog WHERE kind = 'event' AND id = ?1")
    .bind(eventId).first<{ hidden: number | null }>();
  return row?.hidden === 1;
}

/** What the public may know about a hidden event: its name and dates. */
export function hiddenView({ event }: Pick<EventView, "event">): Omit<EventView, "writesOpen" | "organizer"> {
  const { id, name, startsOn, endsOn, timeZone, zoneLabel } = event;
  return {
    event: {
      id, name, startsOn, endsOn, timeZone, zoneLabel, published: false, frozen: false, allowPast: false,
      bannerTitle: "", bannerScript: "", bannerUrl: "", tagline: "", location: "", verse: "", verseRef: "", about: "",
    },
    types: [], venues: [], people: [], sponsors: [], exhibitors: [], users: [], sessions: [],
  };
}

export async function loadEvent(db: D1Database, eventId: string, userId: string | null): Promise<Omit<EventView, "writesOpen" | "organizer">> {
  const [items, rows] = await db.batch<Row | SessionRow>([
    db.prepare("SELECT kind, id, data FROM catalog WHERE event_id = ?1 AND kind <> 'message' ORDER BY kind, sort, id").bind(eventId),
    db.prepare(
      `SELECT s.id, s.title, s.status, s.room_id AS roomId, s.starts_at AS startsAt, s.ends_at AS endsAt,
              s.capacity, s.confirmed_count AS confirmedCount,
              (SELECT COUNT(*) FROM registrations w WHERE w.session_id = s.id AND w.status = 'waitlisted') AS waitlistCount,
              me.status AS myStatus,
              CASE WHEN me.status = 'waitlisted' THEN
                (SELECT COUNT(*) FROM registrations w
                 WHERE w.session_id = s.id AND w.status = 'waitlisted' AND w.seq <= me.seq) END AS waitlistPosition
       FROM sessions s
       LEFT JOIN registrations me ON me.session_id = s.id AND me.user_id = ?2 AND me.status <> 'cancelled'
       LEFT JOIN catalog c ON c.event_id = s.event_id AND c.kind = 'session' AND c.id = s.id
       WHERE s.event_id = ?1 AND s.status <> 'draft'
       ORDER BY s.starts_at, coalesce(c.sort, 0), s.id`,
    ).bind(eventId, userId),
  ]);

  const byKind = (kind: Row["kind"]) =>
    (items?.results as Row[]).filter((row) => row.kind === kind).map((row) => ({ ...JSON.parse(row.data), id: row.id }));
  const info = new Map(byKind("session").map((s) => [s.id, s]));

  return {
    event: byKind("event")[0],
    types: byKind("type"),
    venues: byKind("venue"),
    people: byKind("person"),
    sponsors: byKind("sponsor"),
    exhibitors: byKind("exhibitor"),
    // Someone else's private profile is only a name the visitor may already know.
    users: byKind("user").filter((u) => u.id === userId || !u.isPrivate),
    sessions: (rows?.results as SessionRow[]).map(({ myStatus, waitlistPosition, ...session }) => ({
      ...NO_INFO,
      ...info.get(session.id),
      ...session,
      me: myStatus && { status: myStatus, waitlistPosition },
    })),
  };
}
