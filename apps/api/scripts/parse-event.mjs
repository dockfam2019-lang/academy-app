// Turns an event write-up (Markdown) into private/event.json for import-event.mjs.
//   node scripts/parse-event.mjs <file.md>
// The result holds real names. The private folder is ignored by git: keep it so.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const text = readFileSync(process.argv[2], "utf8").replaceAll("\r\n", "\n");
const slug = (s) =>
  s.normalize("NFKD").toLowerCase().replace(/['’"]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const between = (a, b) => text.slice(text.indexOf(a), text.indexOf(b));
const problems = [];

// Section 5: | Activity | `#B7CDFF` | 41 | Behold; Here Am I |
const types = [...between("## 5.", "## 6.").matchAll(/^\| ([^|]+) \| `(#\w{6})` \| (\d+) \| ([^|]+) \|$/gm)].map(
  ([, name, color, count, subs]) => ({
    id: slug(name), name, color, subtypes: subs.split(";").map((s) => s.trim()), expected: Number(count),
  }),
);
const venues = between("## 6.", "## 7.").split("\n").slice(1).join(" ").split(";").map((v) => v.trim()).filter(Boolean)
  .map((name) => ({ id: slug(name), name }));

// "Ms. Jane Doe ('25) (note)" into its parts.
function person(raw, title, kind = "speaker") {
  const m = raw.trim().match(/^(?:(Mr|Ms|Mrs|Dr)\. )?([^(]+?)(?: \('(\d\d)\))?(?: \(([^)]+)\))?$/);
  if (!m) { problems.push(`person: ${raw}`); return null; }
  const note = m[4] && m[4] !== "no title shown" ? m[4] : "";
  return { id: slug(m[2]), prefix: m[1] ? `${m[1]}.` : "", name: m[2], classYear: m[3] ?? "", title: title === "Other" ? note : title, organization: "", bio: "", website: "", kind };
}
const people = [...between("### Speakers", "Some session cards").matchAll(/^- \*\*(.+?)\*\* \((\d+)\): (.+)$/gm)].flatMap(
  ([, title, count, list]) => {
    const found = list.split(";").map((p) => person(p, title)).filter(Boolean);
    if (found.length !== Number(count)) problems.push(`${title}: expected ${count}, found ${found.length}`);
    return found;
  },
);
for (const [, raw, about] of between("### Featured artists", "### Featured exhibitors").matchAll(/^- \*\*(.+?)\*\*: (.+)$/gm)) {
  const artist = person(raw, about.startsWith("Alumni") ? "Alumni" : "Artist", "artist");
  if (!about.startsWith("Alumni")) {
    artist.website = about.match(/\b[a-z]+\.com\b/)?.[0] ?? "";
    artist.bio = `${about.split(/\. (?=[a-z]+\.com)/)[0].replace(/^./, (c) => c.toUpperCase())}.`;
  }
  people.push(artist);
}
const byKey = new Map(people.map((p) => [`${p.prefix}|${p.name}|${p.classYear}`, p.id]));
if (new Set(people.map((p) => p.id)).size !== people.length) problems.push("two people share an id");

const exhibitors = [...between("### Featured exhibitors", "### Sponsors").matchAll(/^- \*\*(.+?)\*\*(?: \((.+?)\))?: (.+)$/gm)].map(
  ([, name, where, about]) => ({
    id: slug(name), name, booth: where?.match(/booth: (.+)/)?.[1] ?? "",
    description: about.replace(/^described as /, "").replace(/^./, (c) => c.toUpperCase()),
  }),
);
const sponsors = [...between("### Sponsors", "### Attendees").matchAll(/^- \*\*(.+?)\*\*: (.+)$/gm)].flatMap(([, tier, list]) =>
  // Split on ";" only outside brackets.
  list.split(/;(?![^(]*\))/).map((s) => {
    const m = s.trim().match(/^(.+?)(?: \((.+)\))?$/);
    const website = m[2]?.match(/\b[a-z]+\.com\b/)?.[0] ?? "";
    const about = (m[2] ?? "").replace(/;?\s*\b[a-z]+\.com\b/, "").trim();
    return { id: slug(m[1]), name: m[1], tier, website, description: about && `${about[0].toUpperCase()}${about.slice(1)}.` };
  }),
);

const month = { January: 0, February: 1, March: 2, April: 3, May: 4, June: 5, July: 6, August: 7, September: 8, October: 9, November: 10, December: 11 };
// The source gives Mountain Daylight Time, which is 6 hours behind UTC.
function stamp(day, clock) {
  const [, h, m, half] = clock.match(/^(\d+):(\d\d)(am|pm)$/);
  return Date.UTC(day.y, day.m, day.d, (Number(h) % 12) + (half === "pm" ? 12 : 0) + 6, Number(m));
}
const sessions = [];
let day;
for (const line of text.slice(text.indexOf("## 8."), text.indexOf("## 9.")).split("\n")) {
  const heading = line.match(/^### \w+, (\w+) (\d+), (\d{4})$/);
  if (heading) { day = { y: Number(heading[3]), m: month[heading[1]], d: Number(heading[2]) }; continue; }
  const start = line.match(/^(\d+)\. \*\*(.+)\*\* \| (\S+) - (\S+) \| ([^|]+) \| ([^|]+?)(?: \| (.+))?$/);
  if (start) {
    const [, n, title, from, to, venue, kind, tags = ""] = start;
    const [type, subtype = ""] = kind.split(" > ").map((s) => s.trim());
    const venueId = venue.startsWith("(") ? null : slug(venue);
    const t = types.find((x) => x.name === type);
    if (venueId && !venues.some((v) => v.id === venueId)) problems.push(`session ${n}: venue ${venue}`);
    if (!t || (subtype && !t.subtypes.includes(subtype))) problems.push(`session ${n}: type ${kind}`);
    const list = (word) => tags.match(new RegExp(`${word} ([^/]+)`))?.[1].split(",").map((s) => s.trim()) ?? [];
    sessions.push({
      id: `s${n}-${slug(title).slice(0, 40).replace(/-$/, "")}`, title, startsAt: stamp(day, from), endsAt: stamp(day, to),
      venueId, typeId: t?.id, subtype, audience: list("Audience"), subject: list("Subject"), description: "", people: [],
    });
    continue;
  }
  const last = sessions.at(-1);
  const who = line.match(/^ {3}- (Speakers|Moderators): (.+)$/);
  if (who) {
    for (const raw of who[2].split(";")) {
      const p = person(raw, "");
      const id = byKey.get(`${p?.prefix}|${p?.name}|${p?.classYear}`);
      if (id) last.people.push({ id, role: who[1] === "Moderators" ? "moderator" : "speaker" });
      else problems.push(`${last.id}: unknown person ${raw}`);
    }
  } else if (line.startsWith("   - ") && !/No speaker listed|no description on site/.test(line)) {
    // Remarks about how the write-up was made are not part of the description.
    last.description = line.slice(5).replace(/ \((?:Only the Thursday|Original listing)[^)]*\)/, "").trim();
  }
}

const perDay = Object.values(Object.groupBy(sessions, (s) => new Date(s.startsAt).getUTCDate())).map((d) => d.length);
for (const t of types) {
  const n = sessions.filter((s) => s.typeId === t.id).length;
  if (n !== t.expected) problems.push(`${t.name}: expected ${t.expected} sessions, found ${n}`);
  delete t.expected;
}
const event = {
  id: "be-the-light", name: "Be the Light Youth Convention", bannerTitle: "BE THE LIGHT",
  bannerScript: "Centennial Academy Youth Conference 2025", tagline: "One Lord, one faith, one baptism...",
  location: "Centennial Park, Arizona", timeZone: "America/Denver", zoneLabel: "MDT",
  startsOn: "2025-04-23", endsOn: "2025-04-24", bannerUrl: "",
  verse: "There is one body, and one Spirit, even as ye are called in one hope of your calling; One Lord, one faith, one baptism, One God and Father of all, who is above all, and through all, and in you all.",
  verseRef: "Ephesians 4:4-6",
  about: "Join the Academy student body as we celebrate learning, recognize our blessings and become useful in the Kingdom of God.",
};
console.log({ perDay, types: types.length, venues: venues.length, speakers: people.filter((p) => p.kind === "speaker").length, artists: people.filter((p) => p.kind === "artist").length, exhibitors: exhibitors.length, sponsors: sponsors.length, links: sessions.reduce((n, s) => n + s.people.length, 0) });
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
const out = fileURLToPath(new URL("../private/event.json", import.meta.url));
mkdirSync(new URL("../private/", import.meta.url), { recursive: true });
writeFileSync(out, JSON.stringify({ event, types, venues, people, exhibitors, sponsors, sessions }, null, 1));
console.log("Saved to private/event.json");
