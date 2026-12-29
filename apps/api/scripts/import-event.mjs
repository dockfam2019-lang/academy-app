// Loads private/event.json (real names) into the database on THIS computer.
//   node scripts/import-event.mjs           adds what is missing, keeps organizer edits
//   node scripts/import-event.mjs --reset   deletes the event's data and loads it again
// There is no way to send it online: that waits for accounts and a private database.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DEMO_VISITOR, SAMPLE_USERS } from "../src/seed/sample-event.ts";
import { catalogSql, runSql, sessionSql } from "./event-sql.mjs";

const file = fileURLToPath(new URL("../private/event.json", import.meta.url));
if (!existsSync(file)) {
  console.log("No private event on this computer. Showing the sample event.");
  process.exit(0);
}
const data = JSON.parse(readFileSync(file, "utf8"));
const id = data.event.id;
const reset = process.argv.includes("--reset")
  ? [
      `DELETE FROM outbox WHERE registration_id IN (SELECT r.id FROM registrations r JOIN sessions s ON s.id = r.session_id WHERE s.event_id = '${id}');`,
      `DELETE FROM registrations WHERE session_id IN (SELECT id FROM sessions WHERE event_id = '${id}');`,
      `DELETE FROM sessions WHERE event_id = '${id}';`,
      `DELETE FROM catalog WHERE event_id = '${id}';`,
    ]
  : [];
// The event is over, so let people try it anyway. An organizer can switch this off.
const event = { ...data.event, allowPast: true };
const full = { ...data, event, users: [DEMO_VISITOR, ...SAMPLE_USERS] };
await runSql([...reset, ...sessionSql(id, data.sessions), ...catalogSql(id, full, 0)]);
console.log(`${data.event.name} is ready: ${data.sessions.length} sessions, ${data.people.length} people.`);
