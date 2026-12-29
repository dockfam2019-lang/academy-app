// Loads the made-up demo data into the database. Safe to run again: only
// the titles and rooms of rows that already exist are brought up to date.
//   node scripts/seed.mjs                      your local database
//   node scripts/seed.mjs --persist-to <dir>   a local database in another folder
//   node scripts/seed.mjs --remote             the deployed dev database
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { FAKE_SESSIONS, makeFakeAttendee } from "../src/seed/fake-data.ts";

const { values: options } = parseArgs({
  options: { remote: { type: "boolean", default: false }, "persist-to": { type: "string" } },
});

const quote = (value) =>
  typeof value === "number" ? String(value) : `'${String(value).replaceAll("'", "''")}'`;
const row = (values) => `(${values.map(quote).join(", ")})`;

const sessionRows = FAKE_SESSIONS.map((s) =>
  row([s.id, s.eventId, s.title, s.roomId, "published", s.startsAt, s.endsAt, s.capacity]),
);

// The first attendees get a seat; the next ones after that are on the waitlist.
const registrationRows = FAKE_SESSIONS.flatMap((s) =>
  Array.from({ length: s.confirmed + s.waitlisted }, (_, i) => {
    const attendee = makeFakeAttendee(s.firstAttendee + i);
    const status = i < s.confirmed ? "confirmed" : "waitlisted";
    return row([`${s.id}-${attendee.id}`, s.id, attendee.id, status, Date.UTC(2027, 0, 1) + i]);
  }),
);

// The seat counts are not written here: the database triggers count the rows.
const sql = `
INSERT INTO sessions (id, event_id, title, room_id, status, starts_at, ends_at, capacity)
VALUES ${sessionRows.join(", ")} ON CONFLICT (id) DO UPDATE SET title = excluded.title, room_id = excluded.room_id;
INSERT INTO registrations (id, session_id, user_id, status, created_at)
VALUES ${registrationRows.join(", ")} ON CONFLICT DO NOTHING;`;

const wrangler = fileURLToPath(
  new URL("../../../node_modules/wrangler/bin/wrangler.js", import.meta.url),
);
const args = [wrangler, "d1", "execute", "academy-dev", options.remote ? "--remote" : "--local"];
if (options.remote) args.push("--yes");
if (options["persist-to"]) args.push("--persist-to", options["persist-to"]);
args.push("--command", sql);

try {
  await promisify(execFile)(process.execPath, args, {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
  });
  console.log(`Demo data is ready (${options.remote ? "remote" : "local"} database).`);
} catch (error) {
  console.error(error.stderr || error.stdout || error.message);
  process.exit(1);
}
