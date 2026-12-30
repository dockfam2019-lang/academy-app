import { env } from "cloudflare:workers";
import { CATALOG, eventViewSchema } from "@academy/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { toCalendar } from "../src/event/calendar";
import { refusal } from "../src/event/rules";
import app from "../src/index";
import type { Bindings } from "../src/env";
import { SAMPLE_EVENT, SAMPLE_USERS } from "../src/seed/sample-event";

const OPEN: Bindings = { DB: env.DB, DEMO_WRITES: "on" };
const CLOSED: Bindings = { DB: env.DB };
const send = (method: string, path: string, body?: unknown, bindings = OPEN) =>
  app.request(`/api/event${path}`, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }, bindings);
const load = async (userId = "me") => eventViewSchema.parse(await (await app.request(`/api/event?userId=${userId}`, {}, OPEN)).json());
const reason = async (response: Response) => ((await response.json()) as { error: string }).error;

const DAY = 86_400_000;
const start = Date.now() + DAY;
const base = {
  title: "New", status: "published", startsAt: start, endsAt: start + 3_600_000, capacity: 5000, description: "", venueId: null,
  typeId: "workshop", subtype: "", audience: [], subject: [], people: [], limited: false, pinned: false, ticket: false,
};
const { id: _id, ...eventData } = SAMPLE_EVENT.event;

beforeAll(async () => {
  const items: [string, { id: string }][] = [
    ["event", SAMPLE_EVENT.event],
    ...SAMPLE_EVENT.types.map((t): [string, { id: string }] => ["type", t]),
    ...SAMPLE_EVENT.venues.map((v): [string, { id: string }] => ["venue", v]),
    ...SAMPLE_EVENT.people.map((p): [string, { id: string }] => ["person", p]),
    ["user", { ...SAMPLE_USERS[0]!, id: "shy", isPrivate: true } as { id: string }],
    ["user", { ...SAMPLE_USERS[1]!, id: "open" }],
  ];
  await env.DB.batch(items.map(([kind, item], i) =>
    env.DB.prepare("INSERT INTO catalog (event_id, kind, id, sort, data) VALUES ('demo-event', ?1, ?2, ?3, ?4)")
      .bind(kind, item.id, i, JSON.stringify(CATALOG[kind as keyof typeof CATALOG].parse(item)))));
});

describe("who may change the event", () => {
  // The organizer routes have their own tests in organizers.test.ts.
  it.each([
    ["POST", "/signup"], ["POST", "/cancel"], ["POST", "/contact"], ["PUT", "/me/x"],
  ])("closes %s %s on the public site", async (method, path) => {
    const response = await send(method, path, {}, CLOSED);
    expect(response.status).toBe(404);
    expect(await reason(response)).toBe("NOT_FOUND");
  });

  it("shows a private profile only to its owner", async () => {
    expect((await load("someone")).users.map((u) => u.id)).toEqual(["open"]);
    expect((await load("shy")).users.map((u) => u.id)).toEqual(["shy", "open"]);
  });
});

describe("sessions", () => {
  it("saves, shows, signs up, and blocks an overlap", async () => {
    expect((await send("PUT", "/admin/session/a", { ...base, title: "A", venueId: "room-a" })).status).toBe(200);
    expect((await send("PUT", "/admin/session/b", { ...base, title: "B", venueId: "room-a" })).status).toBe(200); // same room is fine
    expect((await send("POST", "/signup", { sessionId: "a", userId: "me" })).status).toBe(201);
    expect(await reason(await send("POST", "/signup", { sessionId: "b", userId: "me" }))).toBe("SCHEDULE_CONFLICT");
    const view = await load();
    expect(view.sessions.map((s) => [s.title, s.venueId, s.me?.status])).toEqual([["A", "room-a", "confirmed"], ["B", "room-a", undefined]]);
  });

  it("moving a session keeps the seats and reports who now has a clash", async () => {
    const later = { startsAt: start + DAY, endsAt: start + DAY + 1000 };
    await send("PUT", "/admin/session/m1", { ...base, ...later });
    await send("PUT", "/admin/session/m2", { ...base, startsAt: start + 2 * DAY, endsAt: start + 2 * DAY + 1000 });
    for (const sessionId of ["m1", "m2"]) await send("POST", "/signup", { sessionId, userId: "mover" });
    const moved = await send("PUT", "/admin/session/m2", { ...base, ...later });
    expect(await moved.json()).toEqual({ ok: true, clashes: 1 });
    expect((await load("mover")).sessions.filter((s) => s.me).length).toBe(2);
  });

  it("offers the waitlist when an organizer limits the seats", async () => {
    const times = { startsAt: start + 3 * DAY, endsAt: start + 3 * DAY + 1000 };
    await send("PUT", "/admin/session/small", { ...base, ...times, capacity: 1, limited: true });
    await send("POST", "/signup", { sessionId: "small", userId: "first" });
    expect(await (await send("POST", "/signup", { sessionId: "small", userId: "second" })).json()).toMatchObject({ status: "waitlisted" });
    await send("PUT", "/admin/session/small", { ...base, ...times, capacity: 2, limited: true });
    expect((await load("second")).sessions.find((s) => s.id === "small")?.me?.status).toBe("confirmed");
    expect(await reason(await send("PUT", "/admin/session/small", { ...base, ...times, capacity: 1, limited: true }))).toBe("BELOW_CONFIRMED");
  });

  it("refuses a session that ends before it starts", async () => {
    const response = await send("PUT", "/admin/session/bad", { ...base, endsAt: base.startsAt - 1 });
    expect(await response.json()).toEqual({ error: "INVALID_REQUEST", fields: ["endsAt"] });
  });

  it("will not delete a session people signed up for, or a venue in use", async () => {
    expect(await reason(await send("DELETE", "/admin/session/a"))).toBe("IN_USE");
    expect(await reason(await send("DELETE", "/admin/venue/room-a"))).toBe("IN_USE");
    expect((await send("DELETE", "/admin/venue/room-d")).status).toBe(200);
    expect((await load()).venues.some((v) => v.id === "room-d")).toBe(false);
  });
});

it("refuses a save from a page opened for another event", async () => {
  const save = (opened: string) => app.request("/api/event/admin/venue/late", {
    method: "PUT", headers: { "content-type": "application/json", "x-event-id": opened }, body: JSON.stringify({ name: "Late" }),
  }, OPEN);
  const refused = await save("some-other-event");
  expect(refused.status).toBe(409);
  expect(await reason(refused)).toBe("EVENT_CHANGED");
  expect((await load()).venues.some((v) => v.id === "late")).toBe(false);
  expect((await save("demo-event")).status).toBe(200);
});

describe("event rules", () => {
  const session = { ...base, id: "s", roomId: null, status: "published" as const, confirmedCount: 0, waitlistCount: 0, people: [], me: null };
  const view = (event = {}, one = {}, type = {}) => ({
    event: { ...eventData, id: "e", frozen: false, allowPast: false, published: true, ...event },
    types: [{ id: "workshop", name: "W", color: "#000000", subtypes: [], limit: null, ...type }],
    sessions: [{ ...session, ...one }, { ...session, id: "other", me: { status: "confirmed" as const, waitlistPosition: null } }],
  });
  it.each([
    ["nothing in the way", view(), start - 1, null],
    ["a frozen event", view({ frozen: true }), start - 1, "FROZEN"],
    ["a pinned session", view({}, { pinned: true }), start - 1, "PINNED"],
    ["a ticket", view({}, { ticket: true }), start - 1, "TICKET"],
    ["a session that started", view(), start, "STARTED"],
    ["a session that ended", view(), session.endsAt, "ENDED"],
    ["an old session, when that is allowed", view({ allowPast: true }), session.endsAt, null],
    ["too many of one type", view({}, {}, { limit: 1 }), start - 1, "TYPE_LIMIT"],
  ])("handles %s", (_name, v, now, expected) => {
    expect(refusal(v, "s", "signup", now)).toBe(expected);
  });
});

describe("calendar file", () => {
  it("has the right times in UTC, escaped text and short lines", () => {
    const title = "Hello, world; a long title that has to continue on the next line of the file — yes";
    const session = { ...base, id: "s", title, roomId: null, status: "published" as const, confirmedCount: 0, waitlistCount: 0, people: [], me: null, venueId: "v", startsAt: Date.UTC(2025, 3, 23, 14), endsAt: Date.UTC(2025, 3, 23, 17, 30) };
    const file = toCalendar({ event: { ...eventData, id: "e", frozen: false, allowPast: false, published: true }, venues: [{ id: "v", name: "Hall" }], sessions: [session] });
    expect(file).toContain("DTSTART:20250423T140000Z\r\nDTEND:20250423T173000Z");
    expect(file.replaceAll("\r\n ", "")).toContain("SUMMARY:Hello\\, world\\; a long title");
    for (const line of file.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});
