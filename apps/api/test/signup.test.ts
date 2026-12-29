import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { signup } from "../src/registration/engine";

it("confirms a signup, and signing up again returns the same registration", async () => {
  await env.DB.prepare(
    `INSERT INTO sessions (id, event_id, title, starts_at, ends_at, capacity)
     VALUES ('signup-basic', 'test-event', 'Basic signup', 1000, 2000, 2)`,
  ).run();
  const input = { sessionId: "signup-basic", userId: "test-user-1" };

  const first = await signup(env.DB, input);
  expect(first).toEqual({
    outcome: "created",
    registrationId: expect.any(String),
    status: "confirmed",
  });

  const second = await signup(env.DB, input);
  expect(second).toEqual({ ...first, outcome: "existing" });

  const session = await env.DB.prepare("SELECT confirmed_count FROM sessions WHERE id = ?1")
    .bind("signup-basic")
    .first();
  expect(session).toEqual({ confirmed_count: 1 });
});
