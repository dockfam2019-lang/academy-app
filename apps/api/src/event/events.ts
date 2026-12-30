// The list of events: starting a new one and choosing which one is on show.
// The event on show is the one with the lowest number in "sort".
import { CATALOG, type EventList, eventSchema, type NewEvent } from "@academy/shared";

const TIME_ZONE = "America/Denver";
const TYPES = {
  Activity: "#B7CDFF", Keynote: "#9EDF7D", Lecture: "#44F4C4",
  "Student Speaker": "#FFBC57", Tournament: "#EFC8FE", Workshop: "#F3827F",
};

export async function listEvents(db: D1Database): Promise<EventList> {
  const { results } = await db.prepare(
    `SELECT id, data, (SELECT COUNT(*) FROM sessions s WHERE s.event_id = catalog.event_id AND s.status <> 'draft') AS sessions
     FROM catalog WHERE kind = 'event' ORDER BY sort, id`,
  ).all<{ id: string; data: string; sessions: number }>();
  return results.map(({ id, data, sessions }, i) => {
    const { name, startsOn, published } = eventSchema.parse(JSON.parse(data));
    return { id, name, startsOn, sessions, published, current: i === 0 };
  });
}

/** What to write after a time on that day: "MST" in winter, "MDT" in summer. */
export function zoneLabel(day: string) {
  const noon = new Date(`${day}T19:00:00Z`); // about midday in Denver
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, timeZoneName: "short" }).formatToParts(noon);
  return parts.find((p) => p.type === "timeZoneName")?.value ?? "MT";
}

/** Makes an empty, hidden event and puts it on show. Null: there is no event to copy from. */
export async function newEvent(db: D1Database, input: NewEvent): Promise<string | null> {
  const { name, startsOn, endsOn, copyFrom } = input;
  if (copyFrom) {
    const source = await db.prepare("SELECT 1 FROM catalog WHERE kind = 'event' AND id = ?1").bind(copyFrom).first();
    if (!source) return null;
  }

  const id = crypto.randomUUID();
  const event = eventSchema.parse({
    name, startsOn, endsOn, bannerTitle: name.toUpperCase().slice(0, 200), timeZone: TIME_ZONE, zoneLabel: zoneLabel(startsOn), published: false,
    bannerScript: "", bannerUrl: "", tagline: "", location: "", verse: "", verseRef: "", about: "",
  });
  const add = "INSERT INTO catalog (event_id, kind, id, sort, data)";
  const extras = copyFrom
    ? [
        db.prepare(
          `${add} SELECT ?1, kind, id, sort, data FROM catalog
           WHERE event_id = ?2 AND kind IN ('type', 'venue', 'person', 'sponsor', 'exhibitor')`,
        ).bind(id, copyFrom),
      ]
    : Object.entries(TYPES).map(([typeName, color], i) =>
        db.prepare(`${add} VALUES (?1, 'type', ?2, ?3, ?4)`).bind(
          id, typeName.toLowerCase().replace(" ", "-"), i + 1,
          JSON.stringify(CATALOG.type.parse({ name: typeName, color, subtypes: [] })),
        ),
      );

  // One batch: either everything is saved or nothing is.
  await db.batch([
    db.prepare(`${add} SELECT ?1, 'event', ?1, coalesce(min(sort), 1) - 1, ?2 FROM catalog WHERE kind = 'event'`)
      .bind(id, JSON.stringify(event)),
    ...extras,
  ]);
  return id;
}

/** Puts an event on show. False: there is no such event. */
export async function showEvent(db: D1Database, id: string) {
  const row = await db.prepare(
    `UPDATE catalog SET sort = (SELECT min(sort) - 1 FROM catalog WHERE kind = 'event')
     WHERE kind = 'event' AND id = ?1 RETURNING id`,
  ).bind(id).first();
  return row !== null;
}
