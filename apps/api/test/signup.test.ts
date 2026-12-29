import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { signup } from "../src/registration/engine";
import { ensureNaiveTable, naiveSignup } from "./naive";
import { assertInvariants, countRows, makeSession } from "./helpers";

const PEOPLE = 200;
const SEATS = 30;

/** Runs the same action n times at once. */
function atOnce<T>(n: number, action: (i: number) => Promise<T>) {
  return Promise.all(Array.from({ length: n }, (_, i) => action(i)));
}

it("confirms a signup, and signing up again returns the same registration", async () => {
  const sessionId = await makeSession(env.DB, { capacity: 2 });
  const input = { sessionId, userId: "test-user-1" };

  const first = await signup(env.DB, input);
  expect(first).toEqual({
    outcome: "created",
    registrationId: expect.any(String),
    status: "confirmed",
  });

  expect(await signup(env.DB, input)).toEqual({ ...first, outcome: "existing" });
  expect(await countRows(env.DB, sessionId)).toEqual({ counter: 1, confirmed: 1, waitlisted: 0 });
});

describe("200 people at once for 30 seats", () => {
  const exactly = { counter: SEATS, confirmed: SEATS, waitlisted: PEOPLE - SEATS };

  it("fills exactly 30 seats through the engine", async () => {
    const sessionId = await makeSession(env.DB, { capacity: SEATS });
    const results = await atOnce(PEOPLE, (i) =>
      signup(env.DB, { sessionId, userId: `burst-${i}` }),
    );

    expect(results.filter((r) => r.outcome === "created")).toHaveLength(PEOPLE);
    expect(await countRows(env.DB, sessionId)).toEqual(exactly);
    await assertInvariants(env.DB, [sessionId]);
  });

  it("fills exactly 30 seats over HTTP", async () => {
    const sessionId = await makeSession(env.DB, { capacity: SEATS });
    const statuses = await atOnce(PEOPLE, async (i) => {
      const response = await exports.default.fetch("http://test.local/api/demo/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, userId: `http-${i}` }),
      });
      await response.text();
      return response.status;
    });

    expect(statuses.filter((status) => status === 201)).toHaveLength(PEOPLE);
    expect(await countRows(env.DB, sessionId)).toEqual(exactly);
    await assertInvariants(env.DB, [sessionId]);
  });

  // If this stops overbooking, the requests above are not really racing each
  // other and the two tests before it prove nothing.
  it("overbooks when the code counts first and saves later (negative control)", async () => {
    await ensureNaiveTable(env.DB);
    const sessionId = "naive-session";
    await atOnce(PEOPLE, (i) =>
      naiveSignup(env.DB, { sessionId, userId: `naive-${i}`, capacity: SEATS }),
    );

    const confirmed = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM spike_naive_signups
       WHERE session_id = ?1 AND status = 'confirmed'`,
    )
      .bind(sessionId)
      .first<number>("n");
    console.log(`naive control: ${confirmed} confirmed for ${SEATS} seats`);
    expect(confirmed).toBeGreaterThan(SEATS);
  });
});

it("turns 20 parallel repeats by one person into one registration", async () => {
  const sessionId = await makeSession(env.DB);
  const results = await atOnce(20, () => signup(env.DB, { sessionId, userId: "impatient" }));

  const outcomes = results.map((r) => r.outcome).sort();
  expect(outcomes).toEqual(["created", ...Array(19).fill("existing")]);
  const ids = results.map((r) => (r.outcome === "refused" ? r.reason : r.registrationId));
  expect(new Set(ids).size).toBe(1);

  const rows = await env.DB.prepare("SELECT id FROM registrations WHERE session_id = ?1")
    .bind(sessionId)
    .all();
  expect(rows.results).toEqual([{ id: ids[0] }]);
  await assertInvariants(env.DB, [sessionId]);
});

describe("refusals", () => {
  it("refuses a seat at an overlapping time, but allows back-to-back sessions", async () => {
    const userId = "busy-person";
    const first = await makeSession(env.DB, { startsAt: 1000, endsAt: 2000 });
    const overlapping = await makeSession(env.DB, { startsAt: 1999, endsAt: 3000 });
    const backToBack = await makeSession(env.DB, { startsAt: 2000, endsAt: 3000 });

    expect(await signup(env.DB, { sessionId: first, userId })).toMatchObject({
      status: "confirmed",
    });
    expect(await signup(env.DB, { sessionId: overlapping, userId })).toEqual({
      outcome: "refused",
      reason: "SCHEDULE_CONFLICT",
    });
    expect(await signup(env.DB, { sessionId: backToBack, userId })).toMatchObject({
      outcome: "created",
      status: "confirmed",
    });
    await assertInvariants(env.DB, [first, overlapping, backToBack]);
  });

  it("gives one seat when one person races for two overlapping sessions", async () => {
    const ids = [await makeSession(env.DB), await makeSession(env.DB)];
    const results = await atOnce(20, (i) =>
      signup(env.DB, { sessionId: ids[i % 2]!, userId: "two-places" }),
    );

    expect(results.filter((r) => r.outcome === "created")).toHaveLength(1);
    await assertInvariants(env.DB, ids);
  });

  it("explains an unknown session and one that is not published", async () => {
    expect(await signup(env.DB, { sessionId: "missing", userId: "u1" })).toEqual({
      outcome: "refused",
      reason: "NOT_FOUND",
    });

    const draft = await makeSession(env.DB);
    await env.DB.prepare("UPDATE sessions SET status = 'draft' WHERE id = ?1").bind(draft).run();
    expect(await signup(env.DB, { sessionId: draft, userId: "u1" })).toEqual({
      outcome: "refused",
      reason: "NOT_OPEN",
    });
  });
});

it("refuses a cancelled session, also for someone who had a seat in it", async () => {
  const sessionId = await makeSession(env.DB);
  await signup(env.DB, { sessionId, userId: "had-a-seat" });
  await env.DB.prepare("UPDATE sessions SET status = 'cancelled' WHERE id = ?1")
    .bind(sessionId)
    .run();
  for (const userId of ["had-a-seat", "newcomer"]) {
    expect(await signup(env.DB, { sessionId, userId })).toEqual({
      outcome: "refused",
      reason: "CANCELLED",
    });
  }
});

// The moment signups open is when most people press the button.
it("gives the right reason when a session is published during the signup", async () => {
  const sessionId = await makeSession(env.DB);
  const setStatus = (status: string) =>
    env.DB.prepare("UPDATE sessions SET status = ?2 WHERE id = ?1").bind(sessionId, status).run();
  await setStatus("draft");

  // The real database, but the session is published right after the first batch.
  const db = {
    prepare: (sql: string) => env.DB.prepare(sql),
    batch: async (statements: D1PreparedStatement[]) => {
      const results = await env.DB.batch(statements);
      await setStatus("published");
      return results;
    },
  } as unknown as D1Database;

  expect(await signup(db, { sessionId, userId: "early-bird" })).toEqual({
    outcome: "refused",
    reason: "NOT_OPEN",
  });
});

it("lets the database refuse a 31st seat even if code skips the engine", async () => {
  const sessionId = await makeSession(env.DB, { capacity: SEATS });
  const insertSeat = (i: number) =>
    env.DB.prepare(
      `INSERT INTO registrations (id, session_id, user_id, status, created_at)
       VALUES (?1, ?2, ?3, 'confirmed', 0)`,
    ).bind(crypto.randomUUID(), sessionId, `direct-${i}`);
  await env.DB.batch(Array.from({ length: SEATS }, (_, i) => insertSeat(i)));

  await expect(insertSeat(SEATS).run()).rejects.toThrow(/CHECK constraint failed: not_overbooked/);
  expect(await countRows(env.DB, sessionId)).toEqual({
    counter: SEATS,
    confirmed: SEATS,
    waitlisted: 0,
  });
});

it("notices a seat counter that is wrong", async () => {
  const sessionId = await makeSession(env.DB);
  await env.DB.prepare("UPDATE sessions SET confirmed_count = 1 WHERE id = ?1")
    .bind(sessionId)
    .run();
  await expect(assertInvariants(env.DB, [sessionId])).rejects.toThrow(/counter equals/);
});

describe("place in line", () => {
  async function me(sessionId: string, userId: string) {
    const response = await exports.default.fetch(
      `http://test.local/api/demo/sessions/${sessionId}?userId=${userId}`,
    );
    expect(response.status).toBe(200);
    return ((await response.json()) as { me: unknown }).me;
  }

  it("numbers the waitlist from 1, and a confirmed person has no number", async () => {
    const sessionId = await makeSession(env.DB, { capacity: 1 });
    for (const userId of ["has-seat", "line-1", "line-2"]) {
      await signup(env.DB, { sessionId, userId });
    }

    expect(await me(sessionId, "has-seat")).toEqual({ status: "confirmed", waitlistPosition: null });
    expect(await me(sessionId, "line-1")).toEqual({ status: "waitlisted", waitlistPosition: 1 });
    expect(await me(sessionId, "line-2")).toEqual({ status: "waitlisted", waitlistPosition: 2 });
    expect(await me(sessionId, "stranger")).toBeNull();
  });

  it("follows the order rows were saved, not the clock, and skips people who left", async () => {
    const sessionId = await makeSession(env.DB, { capacity: 1 });
    await env.DB.prepare(
      `INSERT INTO registrations (id, session_id, user_id, status, created_at) VALUES
       ('clock-1', ?1, 'saved-first', 'waitlisted', 300),
       ('clock-2', ?1, 'saved-second', 'waitlisted', 200),
       ('clock-3', ?1, 'saved-third', 'waitlisted', 100)`,
    )
      .bind(sessionId)
      .run();
    expect(await me(sessionId, "saved-first")).toMatchObject({ waitlistPosition: 1 });
    expect(await me(sessionId, "saved-third")).toMatchObject({ waitlistPosition: 3 });

    await env.DB.prepare("UPDATE registrations SET status = 'cancelled' WHERE id = 'clock-1'").run();
    expect(await me(sessionId, "saved-third")).toMatchObject({ waitlistPosition: 2 });
  });
});
