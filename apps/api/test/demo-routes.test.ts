import { env } from "cloudflare:workers";
import { scheduleViewSchema, sessionViewSchema } from "@academy/shared";
import { beforeAll, describe, expect, it } from "vitest";
import app from "../src/index";
import type { Bindings } from "../src/env";

const OPEN: Bindings = { DB: env.DB, DEMO_WRITES: "on" };
const CLOSED: Bindings = { DB: env.DB };

function signup(body: unknown, bindings: Bindings) {
  return app.request(
    "/api/demo/signup",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    },
    bindings,
  );
}

beforeAll(async () => {
  await env.DB.prepare(
    `INSERT INTO sessions (id, event_id, title, starts_at, ends_at, capacity, status) VALUES
     ('route-open', 'test-event', 'Open', 1000, 2000, 5, 'published'),
     ('route-overlap', 'test-event', 'Overlaps with Open', 1500, 2500, 5, 'published'),
     ('route-cancelled', 'test-event', 'Called off', 7000, 8000, 5, 'cancelled'),
     ('route-draft', 'test-event', 'Not open yet', 5000, 6000, 5, 'draft')`,
  ).run();
});

describe("who may write", () => {
  const body = { sessionId: "route-open", userId: "gate-user" };

  it("looks like an unknown path when demo writes are off", async () => {
    const response = await signup(body, CLOSED);
    const unknown = await app.request("/api/nope", {}, CLOSED);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe(await unknown.text());
  });

  it("checks the gate before the request body", async () => {
    expect((await signup({}, CLOSED)).status).toBe(404);
  });

  it("accepts a signup when demo writes are on", async () => {
    expect((await signup(body, OPEN)).status).toBe(201);
  });
});

describe("signup answers", () => {
  it.each([
    ["a missing id", { sessionId: "route-open" }],
    ["a 65-character id", { sessionId: "route-open", userId: "a".repeat(65) }],
    ["an id with other characters", { sessionId: "route-open", userId: "a b" }],
    ["a body that is not JSON", "{"],
  ])("returns 400 for %s", async (_name, body) => {
    expect((await signup(body, OPEN)).status).toBe(400);
  });

  it("returns 404 for an unknown session", async () => {
    expect((await signup({ sessionId: "missing", userId: "u1" }, OPEN)).status).toBe(404);
  });

  it("returns 409 with the reason when refused", async () => {
    const draft = await signup({ sessionId: "route-draft", userId: "u1" }, OPEN);
    expect(draft.status).toBe(409);
    expect(await draft.json()).toEqual({ error: "NOT_OPEN" });

    const cancelled = await signup({ sessionId: "route-cancelled", userId: "u1" }, OPEN);
    expect(cancelled.status).toBe(409);
    expect(await cancelled.json()).toEqual({ error: "CANCELLED" });

    expect((await signup({ sessionId: "route-open", userId: "u1" }, OPEN)).status).toBe(201);
    const overlap = await signup({ sessionId: "route-overlap", userId: "u1" }, OPEN);
    expect(overlap.status).toBe(409);
    expect(await overlap.json()).toEqual({ error: "SCHEDULE_CONFLICT" });
  });
});

describe("GET /api/demo/sessions/:id", () => {
  const view = (id: string) => app.request(`/api/demo/sessions/${id}`, {}, CLOSED);

  it.each([
    ["route-open", "published"],
    ["route-cancelled", "cancelled"],
  ])("says that %s is %s", async (id, status) => {
    const response = await view(id);
    expect(response.status).toBe(200);
    expect(sessionViewSchema.parse(await response.json()).session.status).toBe(status);
  });

  it("hides a draft: the answer is the same as for an unknown session", async () => {
    const draft = await view("route-draft");
    expect(draft.status).toBe(404);
    expect(await draft.text()).toBe(await (await view("missing")).text());
  });
});

describe("local-only settings", () => {
  it("allows another origin only when DEV_CORS_ORIGIN is set", async () => {
    const origin = "http://localhost:8081";
    const init = { headers: { origin } };
    const header = "access-control-allow-origin";
    const off = await app.request("/api/health", init, CLOSED);
    expect(off.headers.get(header)).toBeNull();
    const on = await app.request("/api/health", init, { ...CLOSED, DEV_CORS_ORIGIN: origin });
    expect(on.headers.get(header)).toBe(origin);
  });
});

describe("the schedule", () => {
  it("lists the event in time order, hides drafts and shows my own status", async () => {
    await env.DB.prepare(
      `INSERT INTO sessions (id, event_id, title, starts_at, ends_at, capacity, status) VALUES
       ('list-late', 'demo-event', 'Late', 90000, 91000, 1, 'published'),
       ('list-early', 'demo-event', 'Early', 80000, 81000, 1, 'published'),
       ('list-draft', 'demo-event', 'Draft', 85000, 86000, 1, 'draft')`,
    ).run();
    for (const [sessionId, userId] of [["list-early", "list-me"], ["list-late", "x1"], ["list-late", "x2"], ["list-late", "list-me"]]) {
      expect((await signup({ sessionId, userId }, OPEN)).status).toBe(201);
    }

    const response = await app.request("/api/demo/schedule?userId=list-me", {}, CLOSED);
    expect(response.status).toBe(200);
    const mine = scheduleViewSchema.parse(await response.json()).sessions
      .filter((s) => s.session.id.startsWith("list-"));
    expect(mine.map((s) => [s.session.id, s.me])).toEqual([
      ["list-early", { status: "confirmed", waitlistPosition: null }],
      ["list-late", { status: "waitlisted", waitlistPosition: 2 }],
    ]);

    const visitor = await app.request("/api/demo/schedule", {}, CLOSED);
    const all = scheduleViewSchema.parse(await visitor.json()).sessions;
    expect(all.every((s) => s.me === null)).toBe(true);
  });
});
