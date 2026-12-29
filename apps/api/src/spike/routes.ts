// TEMPORARY. Test routes for the deployed database spike, removed in plan 01-07.
// Everything they create has an id starting with "spike-<runId>-", and they can
// change or delete nothing else.
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { idSchema } from "@academy/shared";
import type { Bindings } from "../env";
import { requireSpikeToken } from "../gate";
import { setCapacity } from "../registration/engine";
import { createSession } from "../sessions/create";
import { ensureNaiveTable, naiveSignup } from "./naive";

const INVALID = { error: "INVALID_REQUEST" } as const;
const NAIVE_CAPACITY = 30;
const MINUTE = 60_000;
const DAY = Date.UTC(2030, 0, 1);

const runSchema = z.object({ runId: z.string().regex(/^[a-z0-9]{8,16}$/) });
const spikeSessionId = z.string().regex(/^spike-[a-z0-9]{8,16}-[a-z0-9-]{1,30}$/);

/** Matches this run's session ids and no others: a run id has no wildcard characters. */
const pattern = (runId: string) => `spike-${runId}-*`;

export const spikeRoutes = new Hono<{ Bindings: Bindings }>()
  .use("*", requireSpikeToken) // first, so a closed route reveals nothing
  .post(
    "/runs",
    zValidator("json", runSchema, (result, c) => {
      if (!result.success) return c.json(INVALID, 400);
    }),
    async (c) => {
      const { runId } = c.req.valid("json");
      const id = (name: string) => `spike-${runId}-${name}`;
      const at = (minutes: number) => DAY + minutes * MINUTE;
      await ensureNaiveTable(c.env.DB);

      // A and B overlap in time. So do M1 and M2.
      for (const [name, start, capacity] of [
        ["a", 0, 30],
        ["b", 30, 30],
        ["m1", 180, 30],
        ["m2", 210, 20],
      ] as const) {
        const result = await createSession(c.env.DB, {
          id: id(name),
          eventId: id("event"),
          title: `Spike ${name}`,
          roomId: null,
          startsAt: at(start),
          endsAt: at(start + 60),
          capacity,
        });
        // DUPLICATE_ID only means that this is a retry.
        if (!result.ok && result.reason !== "DUPLICATE_ID") throw new Error(result.reason);
      }
      return c.json(
        {
          a: id("a"),
          b: id("b"),
          m1: id("m1"),
          m2: id("m2"),
          naive: id("naive"),
          room: { eventId: id("event"), roomId: id("room"), startsAt: at(360), endsAt: at(420) },
        },
        201,
      );
    },
  )
  .post(
    "/naive-signup",
    zValidator("json", z.object({ sessionId: spikeSessionId, userId: idSchema }), (result, c) => {
      if (!result.success) return c.json(INVALID, 400);
    }),
    async (c) => {
      const input = { ...c.req.valid("json"), capacity: NAIVE_CAPACITY };
      return c.json({ status: await naiveSignup(c.env.DB, input) }, 201);
    },
  )
  .post(
    "/capacity",
    zValidator(
      "json",
      z.object({ sessionId: spikeSessionId, capacity: z.int().min(1).max(5000) }),
      (result, c) => {
        if (!result.success) return c.json(INVALID, 400);
      },
    ),
    async (c) => {
      const result = await setCapacity(c.env.DB, c.req.valid("json"));
      if (result.ok) return c.json({ ok: true }, 200);
      return c.json({ error: result.reason }, result.reason === "NOT_FOUND" ? 404 : 409);
    },
  )
  .get(
    "/runs/:runId/state",
    zValidator("param", runSchema, (result, c) => {
      if (!result.success) return c.json(INVALID, 400);
    }),
    async (c) => {
      const db = c.env.DB;
      const ids = pattern(c.req.valid("param").runId);
      await ensureNaiveTable(db);
      // One batch, so all the answers describe the same moment.
      const [sessions, registrations, outbox, naive, orphans] = await db.batch([
        db
          .prepare(
            `SELECT id, room_id AS roomId, starts_at AS startsAt, ends_at AS endsAt, capacity,
                    confirmed_count AS confirmedCount
             FROM sessions WHERE id GLOB ?1 ORDER BY id`,
          )
          .bind(ids),
        db
          .prepare(
            `SELECT seq, id, session_id AS sessionId, user_id AS userId, status
             FROM registrations WHERE session_id GLOB ?1 ORDER BY seq`,
          )
          .bind(ids),
        db
          .prepare(
            `SELECT o.id, o.kind, o.registration_id AS registrationId,
                    r.session_id AS sessionId, r.user_id AS userId
             FROM outbox o JOIN registrations r ON r.id = o.registration_id
             WHERE r.session_id GLOB ?1 ORDER BY o.id`,
          )
          .bind(ids),
        db
          .prepare(
            `SELECT COUNT(*) AS total,
                    COUNT(DISTINCT CASE WHEN status = 'confirmed' THEN user_id END) AS confirmed
             FROM spike_naive_signups WHERE session_id GLOB ?1`,
          )
          .bind(ids),
        // Outbox rows left behind after their registration was deleted, from any run.
        db.prepare(
          `SELECT COUNT(*) AS n FROM outbox
           WHERE registration_id NOT IN (SELECT id FROM registrations)`,
        ),
      ]);
      return c.json({
        sessions: sessions!.results,
        registrations: registrations!.results,
        outbox: outbox!.results,
        naive: naive!.results[0],
        orphanOutbox: (orphans!.results[0] as { n: number }).n,
      });
    },
  )
  .delete(
    "/runs/:runId",
    zValidator("param", runSchema, (result, c) => {
      if (!result.success) return c.json(INVALID, 400);
    }),
    async (c) => {
      const db = c.env.DB;
      const ids = pattern(c.req.valid("param").runId);
      await ensureNaiveTable(db);
      // Outbox first: afterwards nothing would say which run its rows belong to.
      await db.batch([
        db
          .prepare(
            `DELETE FROM outbox WHERE registration_id IN
               (SELECT id FROM registrations WHERE session_id GLOB ?1)`,
          )
          .bind(ids),
        db.prepare("DELETE FROM registrations WHERE session_id GLOB ?1").bind(ids),
        db.prepare("DELETE FROM sessions WHERE id GLOB ?1").bind(ids),
        db.prepare("DELETE FROM spike_naive_signups WHERE session_id GLOB ?1").bind(ids),
      ]);
      return c.json({ deleted: true }, 200);
    },
  );
