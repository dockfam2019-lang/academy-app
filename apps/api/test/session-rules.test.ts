// Rules the database must keep even when code writes to the tables directly.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { signup } from "../src/registration/engine";
import { assertInvariants, countRows, makeSession } from "./helpers";

const setStatus = (id: string, status: string) =>
  env.DB.prepare("UPDATE sessions SET status = ?2 WHERE id = ?1").bind(id, status).run();

describe("session status", () => {
  it.each(["canceled", "PUBLISHED", ""])("refuses the unknown status '%s'", async (status) => {
    const sessionId = await makeSession(env.DB);
    await expect(setStatus(sessionId, status)).rejects.toThrow(/session_status/);
  });

  it("is a draft when nobody says otherwise", async () => {
    await env.DB.prepare(
      `INSERT INTO sessions (id, event_id, title, starts_at, ends_at, capacity)
       VALUES ('no-status', 'test-event', 'No status', 1000, 2000, 5)`,
    ).run();
    expect(await signup(env.DB, { sessionId: "no-status", userId: "early" })).toEqual({
      outcome: "refused",
      reason: "NOT_OPEN",
    });
  });
});

describe("seats that are not whole numbers", () => {
  it.each([1.5, 0, -1])("refuses a capacity of %s", async (capacity) => {
    const sessionId = await makeSession(env.DB);
    const update = env.DB.prepare("UPDATE sessions SET capacity = ?2 WHERE id = ?1");
    await expect(update.bind(sessionId, capacity).run()).rejects.toThrow(/whole_seats/);
  });
});

describe("registrations that are deleted or moved", () => {
  const seatOf = (sessionId: string, userId: string) =>
    env.DB.prepare("SELECT id FROM registrations WHERE session_id = ?1 AND user_id = ?2")
      .bind(sessionId, userId)
      .first<string>("id");

  it("gives the seat back when a confirmed registration is deleted", async () => {
    const sessionId = await makeSession(env.DB, { capacity: 1 });
    await signup(env.DB, { sessionId, userId: "deleted" });
    await env.DB.prepare("DELETE FROM registrations WHERE id = ?1")
      .bind(await seatOf(sessionId, "deleted"))
      .run();

    expect(await countRows(env.DB, sessionId)).toEqual({ counter: 0, confirmed: 0, waitlisted: 0 });
    expect(await signup(env.DB, { sessionId, userId: "next" })).toMatchObject({
      status: "confirmed",
    });
    await assertInvariants(env.DB, [sessionId]);
  });

  it("keeps the count when a waitlisted or cancelled registration is deleted", async () => {
    const sessionId = await makeSession(env.DB, { capacity: 1 });
    for (const userId of ["seat", "waits", "left"]) await signup(env.DB, { sessionId, userId });
    await env.DB.prepare("UPDATE registrations SET status = 'cancelled' WHERE id = ?1")
      .bind(await seatOf(sessionId, "left"))
      .run();
    await env.DB.prepare("DELETE FROM registrations WHERE session_id = ?1 AND user_id <> 'seat'")
      .bind(sessionId)
      .run();
    expect(await countRows(env.DB, sessionId)).toEqual({ counter: 1, confirmed: 1, waitlisted: 0 });
  });

  it("refuses to move a registration to another session", async () => {
    const from = await makeSession(env.DB);
    const to = await makeSession(env.DB, { startsAt: 3000, endsAt: 4000 });
    await signup(env.DB, { sessionId: from, userId: "mover" });
    const move = env.DB.prepare("UPDATE registrations SET session_id = ?2 WHERE session_id = ?1");
    await expect(move.bind(from, to).run()).rejects.toThrow(/SESSION_ID_FIXED/);
    await assertInvariants(env.DB, [from, to]);
  });
});
