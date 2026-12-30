// 0002_session_rules.sql builds the sessions table again. This runs it on a
// database that already has rows, to prove that nothing is lost on the way.
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { cancel, signup } from "../src/registration/engine";
import { assertInvariants } from "./helpers";

const db = env.UPGRADE_DB;

async function rows(sql: string) {
  return (await db.prepare(sql).all()).results;
}

async function everything() {
  return {
    sessions: await rows("SELECT * FROM sessions ORDER BY id"),
    registrations: await rows("SELECT * FROM registrations ORDER BY seq"),
    outbox: await rows("SELECT * FROM outbox ORDER BY id"),
    // Remembers the highest place in line ever used, so it is never reused.
    lastNumbers: await rows(
      "SELECT * FROM sqlite_sequence WHERE name IN ('registrations', 'outbox') ORDER BY name",
    ),
  };
}

const names = async (type: string) =>
  (
    await rows(
      `SELECT name FROM sqlite_master WHERE type = '${type}' AND name NOT LIKE 'sqlite_%'
       ORDER BY name`,
    )
  ).map((row) => row.name);

it("keeps every row, count, index, link and trigger", async () => {
  const at = env.TEST_MIGRATIONS.findIndex((m) => m.name.startsWith("0002_"));
  expect(at).toBe(2);
  await applyD1Migrations(db, env.TEST_MIGRATIONS.slice(0, at));

  await db.batch([
    db.prepare(`INSERT INTO sessions (id, event_id, title, room_id, status, starts_at, ends_at, capacity)
      VALUES ('full', 'e', 'Full', 'room', 'published', 1000, 2000, 2),
             ('draft', 'e', 'Draft', 'room', 'draft', 2000, 3000, 5),
             ('cancelled', 'e', 'Same slot as Full', 'room', 'cancelled', 1000, 2000, 5),
             ('no-room', 'e', 'No room', NULL, 'published', 5000, 6000, 1)`),
    db.prepare(`INSERT INTO registrations (id, session_id, user_id, status, created_at)
      VALUES ('r1', 'full', 'u1', 'confirmed', 1), ('r2', 'full', 'u2', 'confirmed', 2),
             ('r3', 'full', 'u3', 'waitlisted', 3), ('r4', 'draft', 'u4', 'cancelled', 4),
             ('r5', 'no-room', 'u5', 'confirmed', 5), ('r6', 'no-room', 'u6', 'waitlisted', 6)`),
    db.prepare("DELETE FROM registrations WHERE id = 'r6'"), // leaves a gap in the numbers
    db.prepare("INSERT INTO outbox (kind, registration_id, op_id) VALUES ('promoted', 'r1', 'op')"),
  ]);
  const before = await everything();
  const indexes = await names("index");
  const triggers = await names("trigger");
  expect([before.sessions.length, before.registrations.length, triggers.length]).toEqual([4, 5, 4]);

  await applyD1Migrations(db, env.TEST_MIGRATIONS);

  expect(await everything()).toEqual(before);
  expect(await names("index")).toEqual([...indexes, "organizers_key_hash_unique"].sort()); // added by 0004
  expect(await names("trigger")).toEqual(
    [...triggers, "reg_count_delete", "reg_session_fixed"].sort(),
  );
  expect(await names("table")).not.toContain("sessions_copy");
  expect(await rows("PRAGMA foreign_key_check")).toEqual([]);

  // The link to sessions still works in both directions.
  await expect(db.prepare("DELETE FROM sessions WHERE id = 'full'").run()).rejects.toThrow(
    /FOREIGN KEY/,
  );
  await expect(
    db
      .prepare(
        `INSERT INTO registrations (id, session_id, user_id, status, created_at)
         VALUES ('r9', 'missing', 'u9', 'waitlisted', 9)`,
      )
      .run(),
  ).rejects.toThrow(/FOREIGN KEY/);

  // The room rule still works, for a new session and for one that comes back.
  await expect(
    db
      .prepare(
        `INSERT INTO sessions (id, event_id, title, room_id, starts_at, ends_at, capacity)
         VALUES ('clash', 'e', 'Clash', 'room', 1500, 1600, 5)`,
      )
      .run(),
  ).rejects.toThrow(/ROOM_OVERLAP/);
  await expect(
    db.prepare("UPDATE sessions SET status = 'published' WHERE id = 'cancelled'").run(),
  ).rejects.toThrow(/ROOM_OVERLAP/);

  // The seat rules still work, starting from the counts that were there before.
  expect(await signup(db, { sessionId: "full", userId: "u7" })).toMatchObject({
    status: "waitlisted",
  });
  expect(await cancel(db, { sessionId: "full", userId: "u1" })).toEqual({
    cancelled: true,
    promotedUserIds: ["u3"],
  });
  await assertInvariants(db, ["full", "draft", "cancelled", "no-room"]);
});
