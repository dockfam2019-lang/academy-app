import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import app from "../src/index";
import { createSession, type NewSession } from "../src/sessions/create";
import { makeSession } from "./helpers";

const OVERLAP = { ok: false, reason: "ROOM_OVERLAP" };

/** A session from 1000 to 2000. Each test uses its own room, so tests cannot clash. */
function session(overrides: Partial<NewSession>): NewSession {
  return {
    id: `room-${crypto.randomUUID()}`,
    title: "Room test",
    eventId: "test-event",
    roomId: null,
    startsAt: 1000,
    endsAt: 2000,
    capacity: 30,
    ...overrides,
  };
}

async function idsInRoom(roomId: string) {
  const { results } = await env.DB.prepare("SELECT id FROM sessions WHERE room_id = ?1 ORDER BY id")
    .bind(roomId)
    .all<{ id: string }>();
  return results.map((row) => row.id);
}

function setStatus(id: string, status: string) {
  return env.DB.prepare("UPDATE sessions SET status = ?2 WHERE id = ?1").bind(id, status).run();
}

describe("createSession", () => {
  it.each([
    ["the same time", 1000, 2000],
    ["the last moment", 1999, 3000],
    ["the first moment", 0, 1001],
    ["a time inside it", 1200, 1300],
    ["a time around it", 0, 3000],
  ])("refuses a taken room at %s and adds no row", async (name, startsAt, endsAt) => {
    const roomId = `overlap-${name.replaceAll(" ", "-")}`;
    const first = await makeSession(env.DB, { roomId });
    expect(await createSession(env.DB, session({ roomId, startsAt, endsAt }))).toEqual(OVERLAP);
    expect(await idsInRoom(roomId)).toEqual([first]);
  });

  it("allows back-to-back sessions in one room", async () => {
    const roomId = "back-to-back";
    await makeSession(env.DB, { roomId });
    const after = session({ roomId, startsAt: 2000, endsAt: 3000 });
    const before = session({ roomId, startsAt: 500, endsAt: 1000 });
    expect(await createSession(env.DB, after)).toEqual({ ok: true, id: after.id });
    expect(await createSession(env.DB, before)).toEqual({ ok: true, id: before.id });
  });

  it("allows the same time in another room, or with no room", async () => {
    await makeSession(env.DB, { roomId: "room-one" });
    expect(await createSession(env.DB, session({ roomId: "room-two" }))).toMatchObject({ ok: true });
    expect(await createSession(env.DB, session({ roomId: null }))).toMatchObject({ ok: true });
    expect(await createSession(env.DB, session({ roomId: null }))).toMatchObject({ ok: true });
  });

  it("ignores cancelled sessions", async () => {
    const roomId = "was-cancelled";
    await setStatus(await makeSession(env.DB, { roomId }), "cancelled");
    expect(await createSession(env.DB, session({ roomId }))).toMatchObject({ ok: true });
  });

  it("lets exactly 1 of 20 parallel creates have the slot", async () => {
    const roomId = "popular-room";
    const results = await Promise.all(
      Array.from({ length: 20 }, () => createSession(env.DB, session({ roomId }))),
    );
    const winners = results.filter((r) => r.ok);
    expect(winners).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual(Array(19).fill(OVERLAP));
    expect(await idsInRoom(roomId)).toEqual([winners[0]!.id]);
  });

  it("reports an id that is already used", async () => {
    const s = session({});
    await createSession(env.DB, s);
    expect(await createSession(env.DB, s)).toEqual({ ok: false, reason: "DUPLICATE_ID" });
  });

  it("does not hide other database errors", async () => {
    const backwards = session({ startsAt: 2000, endsAt: 1000 });
    await expect(createSession(env.DB, backwards)).rejects.toThrow(/CHECK constraint failed/);
  });
});

describe("changing sessions", () => {
  it("refuses to move a session onto a taken time or room", async () => {
    const roomId = "move-room";
    await makeSession(env.DB, { roomId });
    const later = await makeSession(env.DB, { roomId, startsAt: 2000, endsAt: 3000 });
    const elsewhere = await makeSession(env.DB, { roomId: "move-other-room" });

    const retime = env.DB.prepare("UPDATE sessions SET starts_at = 1999 WHERE id = ?1").bind(later);
    await expect(retime.run()).rejects.toThrow(/ROOM_OVERLAP/);
    const move = env.DB.prepare("UPDATE sessions SET room_id = ?2 WHERE id = ?1");
    await expect(move.bind(elsewhere, roomId).run()).rejects.toThrow(/ROOM_OVERLAP/);

    const { results } = await env.DB.prepare(
      "SELECT id, room_id, starts_at FROM sessions WHERE id IN (?1, ?2) ORDER BY starts_at",
    )
      .bind(later, elsewhere)
      .all();
    expect(results).toEqual([
      { id: elsewhere, room_id: "move-other-room", starts_at: 1000 },
      { id: later, room_id: roomId, starts_at: 2000 },
    ]);
  });

  it("refuses to bring back a cancelled session when its slot was taken", async () => {
    const roomId = "bring-back";
    const cancelled = await makeSession(env.DB, { roomId });
    await setStatus(cancelled, "cancelled");
    await makeSession(env.DB, { roomId });

    await expect(setStatus(cancelled, "published")).rejects.toThrow(/ROOM_OVERLAP/);
    const status = await env.DB.prepare("SELECT status FROM sessions WHERE id = ?1")
      .bind(cancelled)
      .first("status");
    expect(status).toBe("cancelled");
  });

  it("undoes the whole batch when its last statement overlaps", async () => {
    const roomId = "batch-room";
    const insert = (id: string, startsAt: number, endsAt: number) =>
      env.DB.prepare(
        `INSERT INTO sessions (id, event_id, title, room_id, starts_at, ends_at, capacity)
         VALUES (?1, 'test-event', 'Batch', ?2, ?3, ?4, 5)`,
      ).bind(id, roomId, startsAt, endsAt);

    const batch = env.DB.batch([
      insert("batch-1", 1000, 2000),
      insert("batch-2", 2000, 3000),
      insert("batch-3", 2500, 3500),
    ]);
    await expect(batch).rejects.toThrow(/ROOM_OVERLAP/);
    expect(await idsInRoom(roomId)).toEqual([]);
  });
});

describe("POST /api/demo/sessions", () => {
  const post = (body: unknown) =>
    exports.default.fetch("http://test.local/api/demo/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  it("returns 201, then 409 with only the reason", async () => {
    const roomId = "http-room";
    const first = session({ roomId });
    const created = await post(first);
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({ id: first.id });

    const refused = await post(session({ roomId }));
    expect(refused.status).toBe(409);
    expect(await refused.text()).toBe('{"error":"ROOM_OVERLAP"}');

    const repeated = await post(first);
    expect(repeated.status).toBe(409);
    expect(await repeated.text()).toBe('{"error":"DUPLICATE_ID"}');
  });

  it.each([
    ["an end before the start", { startsAt: 2000, endsAt: 1000 }],
    ["an end equal to the start", { startsAt: 1000, endsAt: 1000 }],
    ["a time that is not a whole number", { startsAt: 1000.5 }],
    ["no seats", { capacity: 0 }],
    ["too many seats", { capacity: 5001 }],
    ["an empty title", { title: "" }],
    ["a title of 121 characters", { title: "a".repeat(121) }],
    ["a room id with other characters", { roomId: "room a" }],
  ])("returns 400 for %s", async (_name, overrides) => {
    const response = await post(session(overrides));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "INVALID_REQUEST" });
  });

  it("looks like an unknown path when demo writes are off, even for a bad body", async () => {
    for (const body of [session({}), {}]) {
      const response = await app.request(
        "/api/demo/sessions",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
        { DB: env.DB },
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "NOT_FOUND" });
    }
  });
});
