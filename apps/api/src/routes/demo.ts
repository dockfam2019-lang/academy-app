// Demo routes with made-up data. The visitor's id comes from the request, which
// is only acceptable for a demo: from Phase 2 it must come from the login.
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import {
  cancelRequestSchema,
  idSchema,
  newSessionSchema,
  type ScheduleView,
  type SessionView,
  signupRequestSchema,
} from "@academy/shared";
import type { Bindings } from "../env";
import { requireDemoWrites } from "../gate";
import { cancel, type RegStatus, signup } from "../registration/engine";
import { createSession } from "../sessions/create";

const INVALID = { error: "INVALID_REQUEST" } as const;

type ScheduleRow = SessionView["session"] & {
  myStatus: RegStatus | null;
  waitlistPosition: number | null;
};

export const demoRoutes = new Hono<{ Bindings: Bindings }>()
  .get(
    "/schedule",
    zValidator("query", z.object({ userId: idSchema.optional() }), (result, c) => {
      if (!result.success) return c.json(INVALID, 400);
    }),
    async (c) => {
      const { results } = await c.env.DB.prepare(
        `SELECT s.id, s.title, s.status, s.room_id AS roomId, s.starts_at AS startsAt,
                s.ends_at AS endsAt, s.capacity, s.confirmed_count AS confirmedCount,
                (SELECT COUNT(*) FROM registrations w
                 WHERE w.session_id = s.id AND w.status = 'waitlisted') AS waitlistCount,
                me.status AS myStatus,
                CASE WHEN me.status = 'waitlisted' THEN
                  (SELECT COUNT(*) FROM registrations w
                   WHERE w.session_id = s.id AND w.status = 'waitlisted'
                     AND w.seq <= me.seq) END AS waitlistPosition
         FROM sessions s
         LEFT JOIN registrations me
           ON me.session_id = s.id AND me.user_id = ?1 AND me.status <> 'cancelled'
         WHERE s.event_id = 'demo-event' AND s.status <> 'draft'
         ORDER BY s.starts_at, s.room_id`,
      )
        .bind(c.req.valid("query").userId ?? null)
        .all<ScheduleRow>();

      const sessions = results.map(({ myStatus, waitlistPosition, ...session }) => ({
        session,
        me: myStatus && { status: myStatus, waitlistPosition },
      }));
      return c.json({ sessions } satisfies ScheduleView, 200);
    },
  )
  .get(
    "/sessions/:id",
    zValidator("param", z.object({ id: idSchema }), (result, c) => {
      if (!result.success) return c.json(INVALID, 400);
    }),
    zValidator("query", z.object({ userId: idSchema.optional() }), (result, c) => {
      if (!result.success) return c.json(INVALID, 400);
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const { userId } = c.req.valid("query");

      const session = await c.env.DB.prepare(
        `SELECT id, title, status, room_id AS roomId, starts_at AS startsAt, ends_at AS endsAt,
                capacity, confirmed_count AS confirmedCount,
                (SELECT COUNT(*) FROM registrations r
                 WHERE r.session_id = sessions.id AND r.status = 'waitlisted') AS waitlistCount
         FROM sessions WHERE id = ?1 AND status <> 'draft'`,
      )
        .bind(id)
        .first<SessionView["session"]>();
      if (!session) return c.json({ error: "NOT_FOUND" }, 404);

      const me = userId
        ? await c.env.DB.prepare(
            // Place in line: how many people are waiting up to and including this
            // one. seq is the order the rows were saved in; clocks can disagree.
            `SELECT status, CASE WHEN status = 'waitlisted' THEN
                      (SELECT COUNT(*) FROM registrations w
                       WHERE w.session_id = ?1 AND w.status = 'waitlisted'
                         AND w.seq <= registrations.seq) END AS waitlistPosition
             FROM registrations
             WHERE session_id = ?1 AND user_id = ?2 AND status <> 'cancelled'`,
          )
            .bind(id, userId)
            .first<{ status: RegStatus; waitlistPosition: number | null }>()
        : null;

      return c.json({ session, me } satisfies SessionView, 200);
    },
  )
  .post(
    "/sessions",
    requireDemoWrites, // first, so a closed route reveals nothing
    zValidator("json", newSessionSchema, (result, c) => {
      if (!result.success) return c.json(INVALID, 400);
    }),
    async (c) => {
      const result = await createSession(c.env.DB, c.req.valid("json"));
      return result.ok ? c.json({ id: result.id }, 201) : c.json({ error: result.reason }, 409);
    },
  )
  .post(
    "/signup",
    requireDemoWrites, // first, so a closed route reveals nothing
    zValidator("json", signupRequestSchema, (result, c) => {
      if (!result.success) return c.json(INVALID, 400);
    }),
    async (c) => {
      const result = await signup(c.env.DB, c.req.valid("json"));
      if (result.outcome === "refused") {
        return c.json({ error: result.reason }, result.reason === "NOT_FOUND" ? 404 : 409);
      }
      return c.json(result, result.outcome === "created" ? 201 : 200);
    },
  )
  .post(
    "/cancel",
    requireDemoWrites, // first, so a closed route reveals nothing
    zValidator("json", cancelRequestSchema, (result, c) => {
      if (!result.success) return c.json(INVALID, 400);
    }),
    async (c) => {
      const { cancelled } = await cancel(c.env.DB, c.req.valid("json"));
      return c.json({ cancelled }, 200); // who got the seat is nobody else's business
    },
  );
