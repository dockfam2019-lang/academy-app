import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { cancel, setCapacity, signup } from "../src/registration/engine";
import { assertInvariants, countRows, makeSession } from "./helpers";

const people = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}-${i}`);

/** Puts a list in random order. Every order must be safe. */
function shuffle<T>(items: T[]): T[] {
  return items
    .map((item) => ({ item, key: Math.random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}

async function statusOf(sessionId: string, userId: string) {
  return env.DB.prepare(
    `SELECT status FROM registrations
     WHERE session_id = ?1 AND user_id = ?2 AND status <> 'cancelled'`,
  )
    .bind(sessionId, userId)
    .first<string>("status");
}

/** Recorded promotions, in the order they happened. */
async function promotedUsers(sessionId: string) {
  const { results } = await env.DB.prepare(
    `SELECT r.user_id FROM outbox o JOIN registrations r ON r.id = o.registration_id
     WHERE r.session_id = ?1 ORDER BY o.id`,
  )
    .bind(sessionId)
    .all<{ user_id: string }>();
  return results.map((r) => r.user_id);
}

it("keeps every rule when signups, cancels and a capacity raise race, 10 times over", async () => {
  for (let round = 0; round < 10; round++) {
    // Two sessions at overlapping times. A starts full, with 15 people waiting,
    // and the first 5 of those will also try to get into B.
    const slot = 100_000 + round * 10_000;
    const a = await makeSession(env.DB, { capacity: 30, startsAt: slot, endsAt: slot + 1000 });
    const b = await makeSession(env.DB, {
      capacity: 20,
      startsAt: slot + 500,
      endsAt: slot + 1500,
    });
    const seated = people("seated", 30);
    const waiting = people("waiting", 15);
    for (const userId of [...seated, ...waiting]) await signup(env.DB, { sessionId: a, userId });
    const both = [...people("both", 30), ...waiting.slice(0, 5)];

    const signups = [
      ...[...people("only-a", 30), ...both].map((userId) => ({ sessionId: a, userId })),
      ...[...people("only-b", 30), ...both].map((userId) => ({ sessionId: b, userId })),
    ];
    const cancels = [
      ...seated.slice(0, 10).map((userId) => ({ sessionId: a, userId })),
      ...both.slice(0, 10).map((userId) => ({ sessionId: b, userId })), // may have nothing yet
    ];
    const actions: (() => Promise<unknown>)[] = [
      ...signups.map((input) => () => signup(env.DB, input)),
      ...cancels.map((input) => () => cancel(env.DB, input)),
      () => setCapacity(env.DB, { sessionId: a, capacity: 35 }),
    ];
    await Promise.all(shuffle(actions).map((action) => action())); // fails if any call throws

    await assertInvariants(env.DB, [a, b]);
    // Far more people want a seat than there are seats, so none may be left over.
    expect(await countRows(env.DB, a)).toMatchObject({ counter: 35, confirmed: 35 });
    expect(await countRows(env.DB, b)).toMatchObject({ counter: 20, confirmed: 20 });
    // Seats really did change hands, and each promotion was recorded once.
    const promoted = await promotedUsers(a);
    expect(promoted.length).toBeGreaterThan(0);
    expect(new Set(promoted).size).toBe(promoted.length);
  }
});

describe("changing the number of seats", () => {
  it("promotes exactly the first 5 eligible people when 30 seats become 35", async () => {
    const sessionId = await makeSession(env.DB, { capacity: 30 });
    const overlapping = await makeSession(env.DB, { startsAt: 1500, endsAt: 2500 });
    for (const userId of people("raise", 40)) await signup(env.DB, { sessionId, userId });
    // raise-31 is second in line, but gets a seat somewhere else at that time.
    await signup(env.DB, { sessionId: overlapping, userId: "raise-31" });

    const expected = ["raise-30", "raise-32", "raise-33", "raise-34", "raise-35"];
    const result = await setCapacity(env.DB, { sessionId, capacity: 35 });
    expect(result).toEqual({ ok: true, promotedUserIds: expect.any(Array) });
    expect(result.ok && [...result.promotedUserIds].sort()).toEqual(expected);
    expect(await promotedUsers(sessionId)).toEqual(expected);

    expect(await statusOf(sessionId, "raise-31")).toBe("waitlisted");
    expect(await countRows(env.DB, sessionId)).toEqual({
      counter: 35,
      confirmed: 35,
      waitlisted: 5,
    });
    await assertInvariants(env.DB, [sessionId, overlapping]);
  });

  it("refuses fewer seats than people who have one, and changes nothing", async () => {
    const sessionId = await makeSession(env.DB, { capacity: 3, startsAt: 5000, endsAt: 6000 });
    for (const userId of people("lower", 5)) await signup(env.DB, { sessionId, userId });
    const read = async () => ({
      session: await env.DB.prepare("SELECT * FROM sessions WHERE id = ?1").bind(sessionId).first(),
      registrations: (
        await env.DB.prepare("SELECT * FROM registrations WHERE session_id = ?1 ORDER BY seq")
          .bind(sessionId)
          .all()
      ).results,
    });
    const before = await read();

    expect(await setCapacity(env.DB, { sessionId, capacity: 2 })).toEqual({
      ok: false,
      reason: "BELOW_CONFIRMED",
    });
    expect(await read()).toEqual(before);
    expect(await promotedUsers(sessionId)).toEqual([]);
  });

  it("allows lowering to exactly the number of people who have a seat", async () => {
    const sessionId = await makeSession(env.DB, { capacity: 5, startsAt: 7000, endsAt: 8000 });
    for (const userId of people("exact", 3)) await signup(env.DB, { sessionId, userId });
    expect(await setCapacity(env.DB, { sessionId, capacity: 3 })).toEqual({
      ok: true,
      promotedUserIds: [],
    });
    await assertInvariants(env.DB, [sessionId]);
  });

  it.each([-1, 0, 2.5, Number.NaN, 5001])("refuses %s seats and changes nothing", async (capacity) => {
    const sessionId = await makeSession(env.DB, { capacity: 5 });
    expect(await setCapacity(env.DB, { sessionId, capacity })).toEqual({
      ok: false,
      reason: "INVALID_CAPACITY",
    });
    const saved = await env.DB.prepare("SELECT capacity FROM sessions WHERE id = ?1")
      .bind(sessionId)
      .first("capacity");
    expect(saved).toBe(5);
  });

  it("explains an unknown session", async () => {
    expect(await setCapacity(env.DB, { sessionId: "missing", capacity: 5 })).toEqual({
      ok: false,
      reason: "NOT_FOUND",
    });
  });
});

// This describes what happens today, not what should happen. Phase 7 should also
// run the fill step for the cancelling person's other waitlisted sessions, and
// then change the last two checks: y gets the seat in A.
it("known gap for Phase 7: freed seat is not offered after a conflict clears", async () => {
  const a = await makeSession(env.DB, { capacity: 1, startsAt: 20_000, endsAt: 21_000 });
  const b = await makeSession(env.DB, { capacity: 1, startsAt: 20_500, endsAt: 21_500 });
  await signup(env.DB, { sessionId: a, userId: "x" });
  await signup(env.DB, { sessionId: a, userId: "y" }); // waits for A
  await signup(env.DB, { sessionId: b, userId: "y" }); // has a seat in B

  // A seat in A frees, but y is busy at that time and is skipped.
  expect(await cancel(env.DB, { sessionId: a, userId: "x" })).toEqual({
    cancelled: true,
    promotedUserIds: [],
  });

  // y leaves B and could now take the seat in A, but nothing offers it.
  expect(await cancel(env.DB, { sessionId: b, userId: "y" })).toMatchObject({ cancelled: true });
  await assertInvariants(env.DB, [a, b]);
  expect(await countRows(env.DB, a)).toEqual({ counter: 0, confirmed: 0, waitlisted: 1 });
  expect(await statusOf(a, "y")).toBe("waitlisted");
});
