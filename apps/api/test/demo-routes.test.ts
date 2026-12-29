import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import app from "../src/index";
import type { Bindings } from "../src/env";

const TOKEN = env.SPIKE_TOKEN;
const OPEN: Bindings = { DB: env.DB, DEMO_WRITES: "on" };
const CLOSED: Bindings = { DB: env.DB };

function signup(body: unknown, bindings: Bindings, headers: Record<string, string> = {}) {
  return app.request(
    "/api/demo/signup",
    {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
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

  it("refuses a wrong token, and a configured token that is too short", async () => {
    const wrong = { "x-spike-token": "wrong" };
    expect((await signup(body, { ...CLOSED, SPIKE_TOKEN: TOKEN }, wrong)).status).toBe(404);
    const short = { "x-spike-token": "short" };
    expect((await signup(body, { ...CLOSED, SPIKE_TOKEN: "short" }, short)).status).toBe(404);
  });

  it("accepts the right token", async () => {
    const response = await signup(
      body,
      { ...CLOSED, SPIKE_TOKEN: TOKEN },
      { "x-spike-token": TOKEN },
    );
    expect(response.status).toBe(201);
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

    expect((await signup({ sessionId: "route-open", userId: "u1" }, OPEN)).status).toBe(201);
    const overlap = await signup({ sessionId: "route-overlap", userId: "u1" }, OPEN);
    expect(overlap.status).toBe(409);
    expect(await overlap.json()).toEqual({ error: "SCHEDULE_CONFLICT" });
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
