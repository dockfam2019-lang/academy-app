import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import app from "../src/index";
import { cancel, signup } from "../src/registration/engine";
import { assertInvariants, countRows, makeSession } from "./helpers";

/** Active user ids with this status, in the order they signed up. */
async function usersWith(sessionId: string, status: "confirmed" | "waitlisted") {
  const { results } = await env.DB.prepare(
    "SELECT user_id FROM registrations WHERE session_id = ?1 AND status = ?2 ORDER BY seq",
  )
    .bind(sessionId, status)
    .all<{ user_id: string }>();
  return results.map((r) => r.user_id);
}

/** Recorded promotions, in the order they happened. */
async function promotions(sessionId: string) {
  const { results } = await env.DB.prepare(
    `SELECT o.registration_id, r.user_id FROM outbox o
     JOIN registrations r ON r.id = o.registration_id
     WHERE r.session_id = ?1 AND o.kind = 'promoted' ORDER BY o.id`,
  )
    .bind(sessionId)
    .all<{ registration_id: string; user_id: string }>();
  return results;
}

// Tests here reuse names, and nobody can hold two seats at the same time. So
// every small session gets its own time slot and cannot clash with another.
let slot = 10_000;
function ownTime() {
  slot += 1000;
  return { startsAt: slot, endsAt: slot + 1000 };
}

/** Signs people up one after another, so the first ones get the seats. */
async function sessionWith(capacity: number, userIds: string[]) {
  const sessionId = await makeSession(env.DB, { capacity, ...ownTime() });
  for (const userId of userIds) await signup(env.DB, { sessionId, userId });
  return sessionId;
}

it("gives 10 seats freed at once to the first 10 eligible people, in order", async () => {
  const sessionId = await makeSession(env.DB, { capacity: 30 });
  await Promise.all(
    Array.from({ length: 200 }, (_, i) => signup(env.DB, { sessionId, userId: `fifo-${i}` })),
  );
  const seated = await usersWith(sessionId, "confirmed");
  const line = await usersWith(sessionId, "waitlisted");
  expect([seated.length, line.length]).toEqual([30, 170]);

  // The third person in line takes a seat in another session at the same time.
  const conflicted = line[2]!;
  const overlapping = await makeSession(env.DB, { startsAt: 1500, endsAt: 2500 });
  expect(await signup(env.DB, { sessionId: overlapping, userId: conflicted })).toMatchObject({
    status: "confirmed",
  });
  const expected = line.filter((userId) => userId !== conflicted).slice(0, 10);

  const results = await Promise.all(
    seated.slice(0, 10).map((userId) => cancel(env.DB, { sessionId, userId })),
  );

  expect(results.every((r) => r.cancelled)).toBe(true);
  expect(results.flatMap((r) => r.promotedUserIds).sort()).toEqual([...expected].sort());

  const promoted = await promotions(sessionId);
  expect(promoted.map((p) => p.user_id)).toEqual(expected); // who, and in which order
  expect(new Set(promoted.map((p) => p.registration_id)).size).toBe(10);

  expect(await usersWith(sessionId, "waitlisted")).toEqual(
    line.filter((userId) => !expected.includes(userId)), // still includes the skipped person
  );
  expect(await countRows(env.DB, sessionId)).toEqual({
    counter: 30,
    confirmed: 30,
    waitlisted: 160,
  });
  await assertInvariants(env.DB, [sessionId, overlapping]);
});

describe("repeated and waitlist cancels", () => {
  it("does nothing the second time", async () => {
    const sessionId = await sessionWith(1, ["seat", "line-1", "line-2"]);
    const input = { sessionId, userId: "seat" };
    expect(await cancel(env.DB, input)).toEqual({ cancelled: true, promotedUserIds: ["line-1"] });
    expect(await cancel(env.DB, input)).toEqual({ cancelled: false, promotedUserIds: [] });
    expect(await usersWith(sessionId, "waitlisted")).toEqual(["line-2"]);
    await assertInvariants(env.DB, [sessionId]);
  });

  it("turns 10 parallel repeats into one cancellation and one promotion", async () => {
    const sessionId = await sessionWith(1, ["seat", "line-1", "line-2"]);
    const results = await Promise.all(
      Array.from({ length: 10 }, () => cancel(env.DB, { sessionId, userId: "seat" })),
    );
    expect(results.filter((r) => r.cancelled)).toHaveLength(1);
    expect(results.flatMap((r) => r.promotedUserIds)).toEqual(["line-1"]);
    expect((await promotions(sessionId)).map((p) => p.user_id)).toEqual(["line-1"]);
    await assertInvariants(env.DB, [sessionId]);
  });

  it("promotes nobody when a waitlisted person leaves", async () => {
    const sessionId = await sessionWith(1, ["seat", "line-1", "line-2"]);
    expect(await cancel(env.DB, { sessionId, userId: "line-1" })).toEqual({
      cancelled: true,
      promotedUserIds: [],
    });
    expect(await usersWith(sessionId, "confirmed")).toEqual(["seat"]);
    expect(await usersWith(sessionId, "waitlisted")).toEqual(["line-2"]);
    expect(await promotions(sessionId)).toEqual([]);
  });

  it("puts someone who cancels and returns at the back of the line", async () => {
    const sessionId = await makeSession(env.DB, { capacity: 1, ...ownTime() });
    const first = await signup(env.DB, { sessionId, userId: "returns" });
    await signup(env.DB, { sessionId, userId: "line-1" });
    await signup(env.DB, { sessionId, userId: "line-2" });

    await cancel(env.DB, { sessionId, userId: "returns" });
    const again = await signup(env.DB, { sessionId, userId: "returns" });

    expect(again).toMatchObject({ outcome: "created", status: "waitlisted" });
    expect(again).not.toMatchObject({
      registrationId: first.outcome === "refused" ? "" : first.registrationId,
    });
    expect(await usersWith(sessionId, "confirmed")).toEqual(["line-1"]);
    expect(await usersWith(sessionId, "waitlisted")).toEqual(["line-2", "returns"]);
  });
});

describe("POST /api/demo/cancel", () => {
  const post = (body: unknown) => ({
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  it("cancels, and does not say who got the seat", async () => {
    const sessionId = await sessionWith(1, ["seat", "line-1"]);
    const send = () =>
      exports.default.fetch(
        "http://test.local/api/demo/cancel",
        post({ sessionId, userId: "seat" }),
      );

    const response = await send();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ cancelled: true });
    expect(await usersWith(sessionId, "confirmed")).toEqual(["line-1"]);

    expect(await (await send()).json()).toEqual({ cancelled: false });
  });

  it("answers cancelled false for a session that does not exist", async () => {
    const response = await exports.default.fetch(
      "http://test.local/api/demo/cancel",
      post({ sessionId: "missing", userId: "seat" }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ cancelled: false });
  });

  it("returns 400 for a bad body, and 404 first when demo writes are off", async () => {
    const bad = post({ sessionId: "x" });
    const open = { DB: env.DB, DEMO_WRITES: "on" };
    const response = await app.request("/api/demo/cancel", bad, open);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "INVALID_REQUEST" });

    const closed = await app.request("/api/demo/cancel", bad, { DB: env.DB });
    expect(closed.status).toBe(404);
  });
});
