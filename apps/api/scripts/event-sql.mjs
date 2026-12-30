// Turns event data into SQL. Used by seed.mjs, import-event.mjs and teacher.mjs.
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { CATALOG } from "../../../packages/shared/src/index.ts";

export const quote = (v) => (v === null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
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

const here = fileURLToPath(new URL("..", import.meta.url));
const wrangler = fileURLToPath(new URL("../../../node_modules/wrangler/bin/wrangler.js", import.meta.url));

/** Runs "wrangler d1" with a private temporary file, which is always deleted afterwards. */
async function withPrivateFile(makeArgs, { before, after }) {
  const folder = mkdtempSync(join(tmpdir(), "academy-sql-"));
  const file = join(folder, "event.sql");
  let failure;
  try {
    before?.(file);
    const { stdout } = await promisify(execFile)(process.execPath, [wrangler, "d1", ...makeArgs(file)], { cwd: here, maxBuffer: 50_000_000 });
    return after ? after(file) : stdout;
  } catch (error) {
    failure = error;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  console.error(failure.stderr || failure.stdout || failure.message);
  process.exit(1);
}

/** Runs SQL and returns what wrangler printed. */
export const runSql = (statements, where = ["--local"]) =>
  withPrivateFile((file) => ["execute", "academy-dev", ...where, "--yes", "--file", file], {
    before: (file) => writeFileSync(file, statements.join("\n"), { mode: 0o600 }),
  });

/** Copies one table of the public database to this computer and returns its rows. */
export const exportTable = (table) =>
  withPrivateFile((file) => ["export", "academy-dev", "--remote", "--skip-confirmation", "--table", table, "--output", file], {
    after: (file) => {
      const copy = new DatabaseSync(":memory:");
      copy.exec(readFileSync(file, "utf8"));
      return copy.prepare(`SELECT * FROM ${table}`).all();
    },
  });
