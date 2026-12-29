// The event pages. Reading is open. Every change stays behind the same gate as
// the demo until there are accounts (Phase 2): then "userId" comes from the
// login, and the organizer routes need the organizer role.
import { zValidator } from "@hono/zod-validator";
import { type Context, Hono } from "hono";
import { z } from "zod";
import { catalogKindSchema, idSchema, messageSchema, sessionSaveSchema, userSchema } from "@academy/shared";
import type { Bindings } from "../env";
import { toCalendar } from "../event/calendar";
import { currentEventId, loadEvent } from "../event/load";
import { refusal } from "../event/rules";
import { deleteItem, parseItem, saveItem, saveSession } from "../event/save";
import { requireDemoWrites } from "../gate";
import { cancel, signup } from "../registration/engine";

type Env = { Bindings: Bindings };
const bad = (result: { success: boolean }, c: Context) => {
  if (!result.success) return c.json({ error: "INVALID_REQUEST" }, 400);
};
const visitor = zValidator("query", z.object({ userId: idSchema.optional(), mine: z.literal("1").optional() }), bad);
const choice = zValidator("json", z.object({ sessionId: idSchema, userId: idSchema }), bad);
const item = zValidator("param", z.object({ kind: catalogKindSchema, id: idSchema }), bad);
const NONE = { error: "NOT_FOUND" } as const;

export const eventRoutes = new Hono<Env>()
  .get("/", visitor, async (c) => {
    const eventId = await currentEventId(c.env.DB);
    if (!eventId) return c.json(NONE, 404);
    const view = await loadEvent(c.env.DB, eventId, c.req.valid("query").userId ?? null);
    return c.json({ ...view, writesOpen: c.env.DEMO_WRITES === "on" }, 200);
  })
  .get("/calendar.ics", visitor, async (c) => {
    const { userId, mine } = c.req.valid("query");
    const eventId = await currentEventId(c.env.DB);
    if (!eventId) return c.json(NONE, 404);
    const view = await loadEvent(c.env.DB, eventId, userId ?? null);
    const sessions = mine ? view.sessions.filter((s) => s.me?.status === "confirmed") : view.sessions;
    return c.body(toCalendar({ ...view, sessions }), 200, {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="${mine ? "my-schedule" : "schedule"}.ics"`,
    });
  })
  .use("*", requireDemoWrites) // everything below changes data
  .post("/signup", choice, async (c) => {
    const input = c.req.valid("json");
    const eventId = await currentEventId(c.env.DB);
    if (!eventId) return c.json(NONE, 404);
    const no = refusal(await loadEvent(c.env.DB, eventId, input.userId), input.sessionId, "signup");
    if (no) return c.json({ error: no }, no === "NOT_FOUND" ? 404 : 409);
    const result = await signup(c.env.DB, input);
    if (result.outcome === "refused") return c.json({ error: result.reason }, 409);
    return c.json(result, result.outcome === "created" ? 201 : 200);
  })
  .post("/cancel", choice, async (c) => {
    const input = c.req.valid("json");
    const eventId = await currentEventId(c.env.DB);
    if (!eventId) return c.json(NONE, 404);
    const no = refusal(await loadEvent(c.env.DB, eventId, input.userId), input.sessionId, "cancel");
    if (no) return c.json({ error: no }, no === "NOT_FOUND" ? 404 : 409);
    return c.json({ cancelled: (await cancel(c.env.DB, input)).cancelled }, 200);
  })
  .post("/contact", zValidator("json", messageSchema, bad), async (c) => {
    const eventId = await currentEventId(c.env.DB);
    if (!eventId) return c.json(NONE, 404);
    await saveItem(c.env.DB, eventId, "message", crypto.randomUUID(), c.req.valid("json"));
    return c.json({ ok: true }, 201);
  })
  .put("/me/:id", zValidator("param", z.object({ id: idSchema }), bad), zValidator("json", userSchema, bad), async (c) => {
    const eventId = await currentEventId(c.env.DB);
    if (!eventId) return c.json(NONE, 404);
    await saveItem(c.env.DB, eventId, "user", c.req.valid("param").id, c.req.valid("json"));
    return c.json({ ok: true }, 200);
  })
  .get("/admin/messages", async (c) => {
    const eventId = await currentEventId(c.env.DB);
    const { results } = await c.env.DB.prepare("SELECT id, data FROM catalog WHERE event_id = ?1 AND kind = 'message' ORDER BY sort DESC")
      .bind(eventId).all<{ id: string; data: string }>();
    return c.json(results.map((m) => ({ ...JSON.parse(m.data), id: m.id })), 200);
  })
  .put("/admin/:kind/:id", item, async (c) => {
    const { kind, id } = c.req.valid("param");
    const eventId = await currentEventId(c.env.DB);
    if (!eventId || (kind === "event" && id !== eventId)) return c.json(NONE, 404);
    const body: unknown = await c.req.json();
    if (kind === "session") {
      const parsed = sessionSaveSchema.safeParse(body);
      if (!parsed.success) return c.json({ error: "INVALID_REQUEST", fields: parsed.error.issues.map((i) => i.path.join(".")) }, 400);
      const saved = await saveSession(c.env.DB, eventId, id, parsed.data);
      return saved.ok ? c.json(saved, 200) : c.json({ error: saved.reason }, 409);
    }
    const parsed = parseItem(kind, body);
    if (!parsed.success) return c.json({ error: "INVALID_REQUEST", fields: parsed.error.issues.map((i) => i.path.join(".")) }, 400);
    await saveItem(c.env.DB, eventId, kind, id, parsed.data);
    return c.json({ ok: true, clashes: 0 }, 200);
  })
  .delete("/admin/:kind/:id", item, async (c) => {
    const { kind, id } = c.req.valid("param");
    const eventId = await currentEventId(c.env.DB);
    if (!eventId || kind === "event") return c.json(NONE, 404);
    const done = await deleteItem(c.env.DB, eventId, kind, id);
    return done === "OK" ? c.json({ ok: true }, 200) : c.json({ error: done }, 409);
  });
