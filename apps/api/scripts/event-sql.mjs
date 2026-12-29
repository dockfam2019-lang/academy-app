// Turns event data into SQL. Used by seed.mjs and import-event.mjs.
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { CATALOG } from "../../../packages/shared/src/index.ts";

const quote = (v) => (v === null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const NO_LIMIT = 5000; // the engine always counts seats; this many means "no limit"

export const sessionSql = (eventId, sessions) =>
  sessions.map((s) =>
    `INSERT INTO sessions (id, event_id, title, room_id, status, starts_at, ends_at, capacity) VALUES (${[
      s.id, eventId, s.title, s.roomId ?? null, "published", s.startsAt, s.endsAt, s.capacity ?? NO_LIMIT,
    ].map(quote).join(", ")}) ON CONFLICT DO NOTHING;`,
  );

const LISTS = { type: "types", venue: "venues", person: "people", sponsor: "sponsors", exhibitor: "exhibitors", session: "sessions", user: "users" };
export function catalogSql(eventId, data, eventSort) {
  const row = (kind, item, sort) =>
    `INSERT INTO catalog (event_id, kind, id, sort, data) VALUES (${[eventId, kind, item.id, sort, JSON.stringify(CATALOG[kind].parse(item))]
      .map(quote).join(", ")}) ON CONFLICT DO NOTHING;`;
  return [
    row("event", data.event, eventSort),
    ...Object.entries(LISTS).flatMap(([kind, list]) => (data[list] ?? []).map((item, i) => row(kind, item, i + 1))),
  ];
}

export async function runSql(statements, where = ["--local"]) {
  const folder = mkdtempSync(join(tmpdir(), "academy-sql-"));
  const file = join(folder, "event.sql");
  try {
    writeFileSync(file, statements.join("\n"), { mode: 0o600 });
    await promisify(execFile)(
      process.execPath,
      [fileURLToPath(new URL("../../../node_modules/wrangler/bin/wrangler.js", import.meta.url)), "d1", "execute", "academy-dev", ...where, "--yes", "--file", file],
      { cwd: fileURLToPath(new URL("..", import.meta.url)), maxBuffer: 50_000_000 },
    );
  } catch (error) {
    console.error(error.stderr || error.stdout || error.message);
    process.exit(1);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
