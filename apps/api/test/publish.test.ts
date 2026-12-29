import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { cancel, publishSession, setCapacity, signup } from "../src/registration/engine";
import { assertInvariants, countRows, makeSession } from "./helpers";

const setStatus = (id: string, status: string) =>
  env.DB.prepare("UPDATE sessions SET status = ?2 WHERE id = ?1").bind(id, status).run();

/** User ids of the recorded promotions, in the order they happened. */
async function promotions(sessionId: string) {
  const { results } = await env.DB.prepare(
    `SELECT r.user_id FROM outbox o JOIN registrations r ON r.id = o.registration_id
     WHERE r.session_id = ?1 ORDER BY o.id`,
  )
    .bind(sessionId)
    .all<{ user_id: string }>();
  return results.map((row) => row.user_id);
}

it("gives a seat freed during a draft to the first in line, not to a newcomer", async () => {
  const sessionId = await makeSession(env.DB, { capacity: 1, startsAt: 1000, endsAt: 2000 });
  for (const userId of ["w1", "w2", "w3"]) await signup(env.DB, { sessionId, userId });
  await setStatus(sessionId, "draft");
  await cancel(env.DB, { sessionId, userId: "w1" });
  expect(await countRows(env.DB, sessionId)).toMatchObject({ confirmed: 0, waitlisted: 2 });

  const [published, newcomer] = await Promise.all([
    publishSession(env.DB, { sessionId }),
    signup(env.DB, { sessionId, userId: "newcomer" }),
  ]);

  expect(published).toEqual({ ok: true, promotedUserIds: ["w2"] });
  expect(newcomer).not.toMatchObject({ status: "confirmed" });
  expect(await promotions(sessionId)).toEqual(["w2"]);
  await assertInvariants(env.DB, [sessionId]);
});

it("fills seats added during a draft, in order, and skips a time conflict", async () => {
  const sessionId = await makeSession(env.DB, { capacity: 1, startsAt: 3000, endsAt: 4000 });
  const other = await makeSession(env.DB, { startsAt: 3500, endsAt: 4500 });
  for (const userId of ["a", "b", "c", "d", "e"]) await signup(env.DB, { sessionId, userId });
  await signup(env.DB, { sessionId: other, userId: "b" });
  await setStatus(sessionId, "draft");
  expect(await setCapacity(env.DB, { sessionId, capacity: 3 })).toEqual({
    ok: true,
    promotedUserIds: [],
  });

  expect(await publishSession(env.DB, { sessionId })).toMatchObject({ ok: true });
  expect(await promotions(sessionId)).toEqual(["c", "d"]);
  await assertInvariants(env.DB, [sessionId, other]);
});

it("is safe to repeat", async () => {
  const sessionId = await makeSession(env.DB, { capacity: 1, startsAt: 5000, endsAt: 6000 });
  for (const userId of ["seat", "line"]) await signup(env.DB, { sessionId, userId });
  const again = { ok: true, promotedUserIds: [] };
  expect(await publishSession(env.DB, { sessionId })).toEqual(again);
  expect(await publishSession(env.DB, { sessionId })).toEqual(again);
  expect(await countRows(env.DB, sessionId)).toMatchObject({ confirmed: 1, waitlisted: 1 });
});

// Its people may have taken seats elsewhere since. What to do about that is
// still to be decided (planning note in Phase 4 of the roadmap).
it("does not bring back a cancelled session", async () => {
  const sessionId = await makeSession(env.DB);
  await setStatus(sessionId, "cancelled");
  expect(await publishSession(env.DB, { sessionId })).toEqual({ ok: false, reason: "CANCELLED" });
  const status = await env.DB.prepare("SELECT status FROM sessions WHERE id = ?1")
    .bind(sessionId)
    .first("status");
  expect(status).toBe("cancelled");
});

it("explains an unknown session", async () => {
  expect(await publishSession(env.DB, { sessionId: "missing" })).toEqual({
    ok: false,
    reason: "NOT_FOUND",
  });
});
