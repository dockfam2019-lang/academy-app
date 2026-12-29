import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { Bindings } from "../src/env";
import app from "../src/index";
import { cancel, signup } from "../src/registration/engine";
import { makeSession } from "./helpers";

const TOKEN = env.SPIKE_TOKEN;
const WITH_TOKEN: Bindings = { DB: env.DB, SPIKE_TOKEN: TOKEN };

const ROUTES = [
  ["POST", "/api/spike/runs"],
  ["POST", "/api/spike/naive-signup"],
  ["POST", "/api/spike/capacity"],
  ["GET", "/api/spike/runs/gatetest1/state"],
  ["DELETE", "/api/spike/runs/gatetest1"],
] as const;

function send(
  method: string,
  path: string,
  { body, token = TOKEN, bindings = WITH_TOKEN }: {
    body?: unknown;
    token?: string | null;
    bindings?: Bindings;
  } = {},
) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token !== null) headers["x-spike-token"] = token;
  const init: RequestInit = { method, headers };
  if (method === "POST") init.body = JSON.stringify(body ?? {});
  return app.request(path, init, bindings);
}

type State = {
  sessions: { id: string; confirmedCount: number; capacity: number }[];
  registrations: { userId: string }[];
  outbox: { userId: string }[];
  naive: { total: number; confirmed: number };
  orphanOutbox: number;
};
async function stateOf(runId: string) {
  const response = await send("GET", `/api/spike/runs/${runId}/state`);
  expect(response.status).toBe(200);
  return response.json<State>();
}

describe.each(ROUTES)("%s %s", (method, path) => {
  it.each([
    ["no token", null, TOKEN],
    ["a wrong token", "wrong-token-wrong-token-wrong-token-wrong", TOKEN],
    ["an unset SPIKE_TOKEN", TOKEN, undefined],
    ["an unset SPIKE_TOKEN and an empty token", "", undefined],
  ])("returns 404 with %s, even when demo writes are on", async (_name, token, secret) => {
    const bindings: Bindings = { DB: env.DB, DEMO_WRITES: "on", SPIKE_TOKEN: secret };
    const response = await send(method, path, { token, bindings });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "NOT_FOUND" });
  });
});

describe("validation", () => {
  it.each(["short", "a".repeat(17), "UPPERCASE1", "has-a-dash", "star*star*"])(
    "returns 400 for the run id %s",
    async (runId) => {
      const path = `/api/spike/runs/${encodeURIComponent(runId)}`;
      expect((await send("POST", "/api/spike/runs", { body: { runId } })).status).toBe(400);
      expect((await send("GET", `${path}/state`)).status).toBe(400);
      expect((await send("DELETE", path)).status).toBe(400);
    },
  );

  it("does not touch sessions that are not from a spike run", async () => {
    const sessionId = await makeSession(env.DB, { capacity: 5 });
    const body = { sessionId, capacity: 9, userId: "u" };
    expect((await send("POST", "/api/spike/capacity", { body })).status).toBe(400);
    expect((await send("POST", "/api/spike/naive-signup", { body })).status).toBe(400);
  });
});

/** Fills one run with signups, a cancel, a promotion and a naive signup. */
async function busyRun(runId: string) {
  const created = await send("POST", "/api/spike/runs", { body: { runId } });
  expect(created.status).toBe(201);
  const { m2, naive } = await created.json<{ m2: string; naive: string }>();
  for (let i = 0; i < 22; i++) {
    await signup(env.DB, { sessionId: m2, userId: `${runId}-u${i}` });
  }
  await cancel(env.DB, { sessionId: m2, userId: `${runId}-u0` });
  const raise = await send("POST", "/api/spike/capacity", { body: { sessionId: m2, capacity: 21 } });
  expect(raise.status).toBe(200);
  const body = { sessionId: naive, userId: `${runId}-u0` };
  expect((await send("POST", "/api/spike/naive-signup", { body })).status).toBe(201);
}

it("deletes every row of one run and nothing else", async () => {
  const demo = await makeSession(env.DB, { capacity: 1 });
  await signup(env.DB, { sessionId: demo, userId: "demo-1" });
  await signup(env.DB, { sessionId: demo, userId: "demo-2" });
  await cancel(env.DB, { sessionId: demo, userId: "demo-1" }); // makes an outbox row
  await busyRun("deleterun1");
  await busyRun("deleterun2");

  const before = await stateOf("deleterun1");
  expect(before.sessions).toHaveLength(4);
  expect(before.registrations).toHaveLength(22);
  expect(before.outbox.map((row) => row.userId)).toEqual(["deleterun1-u20", "deleterun1-u21"]);
  expect(before.naive).toEqual({ total: 1, confirmed: 1 });
  const other = await stateOf("deleterun2");

  expect((await send("DELETE", "/api/spike/runs/deleterun1")).status).toBe(200);

  expect(await stateOf("deleterun1")).toEqual({
    sessions: [],
    registrations: [],
    outbox: [],
    naive: { total: 0, confirmed: 0 },
    orphanOutbox: 0,
  });
  expect(await stateOf("deleterun2")).toEqual(other);
  const left = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM outbox) AS outbox,
            (SELECT COUNT(*) FROM registrations WHERE session_id = ?1) AS demo,
            (SELECT COUNT(*) FROM sessions WHERE id = ?1) AS session`,
  )
    .bind(demo)
    .first();
  expect(left).toEqual({ outbox: 3, demo: 2, session: 1 }); // 2 from the other run, 1 demo
});
