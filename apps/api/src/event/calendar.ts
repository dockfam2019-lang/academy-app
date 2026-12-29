// Makes calendar files (.ics) that Apple, Google and Outlook calendars can read.
import type { EventView } from "@academy/shared";

const escape = (text: string) => text.replace(/[\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
// Times are written in UTC, so every calendar shows the right moment.
const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");

/** Lines may be at most 75 bytes. The rest continues on the next line after a space. */
function fold(line: string) {
  const parts: string[] = [];
  let part = "";
  let size = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (size + bytes > 73) {
      parts.push(part);
      part = "";
      size = 0;
    }
    part += char;
    size += bytes;
  }
  return [...parts, part].join("\r\n ");
}

export function toCalendar(view: Pick<EventView, "event" | "venues" | "sessions">, now = Date.now()) {
  const venue = new Map(view.venues.map((v) => [v.id, v.name]));
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Academy App//EN", "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escape(view.event.name)}`,
    ...view.sessions.flatMap((s) => [
      "BEGIN:VEVENT",
      `UID:${s.id}@${view.event.id}`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(s.startsAt)}`,
      `DTEND:${stamp(s.endsAt)}`,
      `SUMMARY:${escape(s.title)}`,
      ...(s.description ? [`DESCRIPTION:${escape(s.description)}`] : []),
      `LOCATION:${escape([venue.get(s.venueId ?? ""), view.event.location].filter(Boolean).join(", "))}`,
      ...(s.status === "cancelled" ? ["STATUS:CANCELLED"] : []),
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
