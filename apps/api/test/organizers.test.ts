// Teachers with a private link, hidden events, and starting a new event.
import { env } from "cloudflare:workers";
import { CATALOG, eventListSchema, eventViewSchema } from "@academy/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { zoneLabel } from "../src/event/events";
import { hashKey } from "../src/gate";
import app from "../src/index";
import type { Bindings } from "../src/env";
import { SAMPLE_EVENT, SAMPLE_USERS } from "../src/seed/sample-event";

const PUBLIC: Bindings = { DB: env.DB }; // DEMO_WRITES is off, as on the public site
const GOOD = "good-key";
const REVOKED = "revoked-key";

type Options = { key?: string; body?: unknown; origin?: string; bindings?: Bindings; site?: string };
function send(method: string, path: string, { key, body, origin, bindings = PUBLIC, site = "http://localhost" }: Options = {}) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (key) headers.cookie = `academy_organizer=${key}`;
  if (origin) headers.origin = origin;
  return app.request(`${site}/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, bindings);
}
const admin = (method: string, path: string, body?: unknown) => send(method, `/event/admin${path}`, { key: GOOD, body });
const reason = async (response: Response) => ((await response.json()) as { error: string }).error;
const view = async (key?: string) => eventViewSchema.parse(await (await send("GET", "/event", { key })).json());
const list = async () => eventListSchema.parse(await (await admin("GET", "/events")).json());

const session = {
  title: "Secret session", status: "published", startsAt: 1000, endsAt: 2000, capacity: 5000, description: "", venueId: null,
  typeId: null, subtype: "", audience: [], subject: [], people: [],
};
const dates = { startsOn: "2027-01-15", endsOn: "2027-01-16" };
async function startEvent(body: object = {}) {
  const response = await admin("POST", "/new-event", { name: "Winter Day", ...dates, ...body });
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

async function addSampleEvent() {
  const items: [keyof typeof CATALOG, { id: string }][] = [
    ["event", SAMPLE_EVENT.event], ["type", SAMPLE_EVENT.types[0]!], ["venue", SAMPLE_EVENT.venues[0]!],
    ["person", SAMPLE_EVENT.people[0]!], ["sponsor", SAMPLE_EVENT.sponsors[0]!], ["exhibitor", SAMPLE_EVENT.exhibitors[0]!],
    ["user", { ...SAMPLE_USERS[0]!, id: "someone" }],
  ];
  await env.DB.batch(items.map(([kind, item]) =>
    env.DB.prepare("INSERT INTO catalog (event_id, kind, id, sort, data) VALUES ('demo-event', ?1, ?2, 100, ?3)")
      .bind(kind, item.id, JSON.stringify(CATALOG[kind].parse(item)))));
  expect((await admin("PUT", "/session/old", { ...session, title: "Old session" })).status).toBe(200);
}

beforeEach(async () => {
  await env.DB.batch(["sessions", "catalog", "organizers"].map((table) => env.DB.prepare(`DELETE FROM ${table}`)));
  const add = env.DB.prepare("INSERT INTO organizers (id, name, key_hash, created_at, revoked_at) VALUES (?1, ?2, ?3, 1, ?4)");
  await env.DB.batch([
    add.bind("1", "Teacher Example", await hashKey(GOOD), null),
    add.bind("2", "Former Example", await hashKey(REVOKED), 2),
  ]);
});

describe("signing in", () => {
  it("sets a cookie that lasts and that page scripts cannot read", async () => {
    const response = await send("POST", "/event/login", { body: { key: GOOD } });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ name: "Teacher Example" });
    const cookie = response.headers.get("set-cookie")!;
    for (const part of [`academy_organizer=${GOOD}`, "HttpOnly", "SameSite=Lax", "Path=/api", "Max-Age=15552000"]) expect(cookie).toContain(part);
    expect(cookie).not.toContain("Secure");
  });

  it("adds Secure on https", async () => {
    const response = await send("POST", "/event/login", { body: { key: GOOD }, site: "https://school.example" });
    expect(response.headers.get("set-cookie")).toContain("Secure");
  });

  it.each([["a wrong key", { key: "wrong" }], ["a revoked key", { key: REVOKED }], ["no key", {}]])("refuses %s", async (_name, body) => {
    const response = await send("POST", "/event/login", { body });
    expect(response.status).toBe(401);
    expect(await reason(response)).toBe("BAD_KEY");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("signing out clears the cookie", async () => {
    const response = await send("POST", "/event/logout", { key: GOOD });
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toMatch(/academy_organizer=;.*Max-Age=0/);
  });
});

describe("the organizer routes", () => {
  const ROUTES: [string, string, unknown, number][] = [
    ["GET", "/events", undefined, 200],
    ["GET", "/messages", undefined, 200],
    ["POST", "/new-event", { name: "New", ...dates }, 201],
    ["POST", "/show/demo-event", undefined, 200],
    ["PUT", "/venue/x", { name: "Room" }, 200],
    ["PUT", "/session/x", session, 200],
    ["PUT", "/event/demo-event", SAMPLE_EVENT.event, 200],
    ["DELETE", "/venue/x", undefined, 200],
  ];
  it.each(ROUTES)("%s %s needs a valid key", async (method, path, body, expected) => {
    await addSampleEvent();
    for (const key of [undefined, "wrong", REVOKED]) {
      const response = await send(method, `/event/admin${path}`, { key, body });
      expect(response.status).toBe(401);
      expect(await reason(response)).toBe("NOT_SIGNED_IN");
    }
    expect((await admin(method, path, body)).status).toBe(expected);
  });

  it("are open for local development", async () => {
    expect((await send("GET", "/event/admin/events", { bindings: { ...PUBLIC, DEMO_WRITES: "on" } })).status).toBe(200);
  });

  it("do not open the attendee routes", async () => {
    await addSampleEvent();
    expect((await send("POST", "/event/signup", { key: GOOD, body: { sessionId: "old", userId: "u" } })).status).toBe(404);
  });

  it("refuse a change sent by another website", async () => {
    const body = { name: "Room" };
    await addSampleEvent();
    const put = (options: Options) => send("PUT", "/event/admin/venue/x", { key: GOOD, body, ...options });
    for (const origin of ["https://evil.example", "null"]) {
      const response = await put({ origin });
      expect(response.status).toBe(403);
      expect(await reason(response)).toBe("WRONG_ORIGIN");
    }
    expect((await put({ origin: "http://localhost" })).status).toBe(200);
    const dev = "http://localhost:8081";
    expect((await put({ origin: dev, bindings: { ...PUBLIC, DEV_CORS_ORIGIN: dev } })).status).toBe(200);
  });
});

describe("a hidden event", () => {
  it("shows the public only its name and dates", async () => {
    const id = await startEvent();
    const event = (await view(GOOD)).event;
    await admin("PUT", `/event/${id}`, { ...event, about: "Secret text", location: "Secret place" });
    await admin("PUT", "/venue/v", { name: "Secret room" });
    await admin("PUT", "/person/p", { ...SAMPLE_EVENT.people[0], name: "Secret person" });
    await admin("PUT", "/session/hidden-one", session);

    const text = await (await send("GET", "/event")).text();
    expect(text).not.toContain("Secret");
    const { event: shown, organizer, writesOpen, ...lists } = eventViewSchema.parse(JSON.parse(text));
    expect(shown).toMatchObject({ id, name: "Winter Day", ...dates, timeZone: "America/Denver", zoneLabel: "MST", published: false, bannerTitle: "" });
    expect([organizer, writesOpen]).toEqual([false, false]);
    for (const items of Object.values(lists)) expect(items).toEqual([]);

    for (const path of ["/event/calendar.ics", "/event/calendar.ics?mine=1&userId=u", "/demo/sessions/hidden-one"]) {
      expect((await send("GET", path)).status).toBe(404);
      expect((await send("GET", path, { key: REVOKED })).status).toBe(404);
      expect((await send("GET", path, { key: GOOD })).status).toBe(200);
    }
    expect(await view(GOOD)).toMatchObject({ organizer: true, event: { about: "Secret text" }, sessions: [{ title: "Secret session" }] });
  });

  it("stays hidden until an organizer publishes it", async () => {
    const id = await startEvent();
    const { published: _published, ...event } = (await view(GOOD)).event;
    await admin("PUT", `/event/${id}`, event); // does not say
    expect((await view()).event.published).toBe(false);
    await admin("PUT", "/session/s", session);
    await admin("PUT", `/event/${id}`, { ...event, published: true });
    expect(await view()).toMatchObject({ organizer: false, event: { published: true }, sessions: [{ id: "s" }] });
    expect((await send("GET", "/demo/sessions/s")).status).toBe(200);
  });
});

describe("starting and choosing an event", () => {
  it("works when there is no event at all", async () => {
    for (const [key, organizer] of [[undefined, false], [GOOD, true]] as const) {
      const response = await send("GET", "/event", { key });
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "NO_EVENT", organizer });
    }
    const id = await startEvent();
    const made = await view(GOOD);
    expect(made.event).toMatchObject({ id, bannerTitle: "WINTER DAY", zoneLabel: "MST", published: false });
    expect(made.types.map((t) => t.name)).toEqual(["Activity", "Keynote", "Lecture", "Student Speaker", "Tournament", "Workshop"]);
    expect(made.types.every((t) => t.subtypes.length === 0)).toBe(true);
    expect([...made.venues, ...made.people, ...made.sessions]).toEqual([]);
  });

  it("copies the lists of an earlier event, but not its sessions or users", async () => {
    await addSampleEvent();
    const id = await startEvent({ copyFrom: "demo-event" });
    const made = await view(GOOD);
    expect(made.event.id).toBe(id);
    for (const kind of ["types", "venues", "people", "sponsors", "exhibitors"] as const) {
      expect(made[kind].map((x) => x.id)).toEqual([SAMPLE_EVENT[kind][0]!.id]);
    }
    const { results } = await env.DB.prepare("SELECT kind FROM catalog WHERE event_id = ?1 ORDER BY kind").bind(id).all<{ kind: string }>();
    expect(results.map((r) => r.kind)).toEqual(["event", "exhibitor", "person", "sponsor", "type", "venue"]);
    expect(made.sessions).toEqual([]);
  });

  it("refuses to copy an unknown event, and dates in the wrong order", async () => {
    expect((await admin("POST", "/new-event", { name: "X", ...dates, copyFrom: "missing" })).status).toBe(404);
    expect((await admin("POST", "/new-event", { name: "X", startsOn: "2027-01-16", endsOn: "2027-01-15" })).status).toBe(400);
    expect(await list()).toEqual([]);
  });

  it("lists the events and puts another one on show", async () => {
    await addSampleEvent();
    const id = await startEvent();
    const old = { id: "demo-event", name: "Sample Symposium", startsOn: "2027-04-10", sessions: 1, published: true };
    const fresh = { id, name: "Winter Day", startsOn: "2027-01-15", sessions: 0, published: false };
    expect(await list()).toEqual([{ ...fresh, current: true }, { ...old, current: false }]);
    expect((await admin("POST", "/show/demo-event")).status).toBe(200);
    expect(await list()).toEqual([{ ...old, current: true }, { ...fresh, current: false }]);
    expect((await view()).event.id).toBe("demo-event");
    expect((await admin("POST", "/show/missing")).status).toBe(404);
  });

  it("never overwrites a session of another event", async () => {
    await addSampleEvent();
    await startEvent();
    const response = await admin("PUT", "/session/old", { ...session, title: "Changed" });
    expect(response.status).toBe(409);
    expect(await reason(response)).toBe("ID_TAKEN");
    await admin("DELETE", "/session/old");
    const row = await env.DB.prepare("SELECT title, event_id FROM sessions WHERE id = 'old'").first();
    expect(row).toEqual({ title: "Old session", event_id: "demo-event" });
  });

  it("knows winter time from summer time", () => {
    expect(["2027-01-15", "2027-03-13", "2027-03-14", "2027-07-01"].map(zoneLabel)).toEqual(["MST", "MST", "MDT", "MDT"]);
  });
});
