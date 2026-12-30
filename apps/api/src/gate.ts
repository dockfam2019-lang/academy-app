// Decides who may do what.
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { Bindings } from "./env";

type Env = { Bindings: Bindings };

/**
 * Keeps demo write routes closed on the public site. They open only when
 * DEMO_WRITES is "on" (local development and tests). Everyone else gets the
 * same answer as for a path that does not exist.
 */
export const requireDemoWrites = createMiddleware<Env>(async (c, next) => {
  if (c.env.DEMO_WRITES === "on") return next();
  return c.notFound();
});

/** Refuses changes sent by a page on some other website. */
export const refuseOtherSites = createMiddleware<Env>(async (c, next) => {
  const origin = c.req.header("origin"); // browsers add this; other programs may not
  const onlyReads = ["GET", "HEAD", "OPTIONS"].includes(c.req.method);
  const allowed = [new URL(c.req.url).origin, c.env.DEV_CORS_ORIGIN];
  if (onlyReads || !origin || allowed.includes(origin)) return next();
  return c.json({ error: "WRONG_ORIGIN" }, 403);
});

// ---- Organizers: teachers with a private link. The key in the link is kept in
// a cookie that scripts on the page cannot read. The database has only its hash.

const COOKIE = "academy_organizer";
const DAYS_180 = 180 * 24 * 60 * 60;

export async function hashKey(key: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The organizer this key belongs to, or null if it is wrong or revoked. */
export async function findOrganizer(db: D1Database, key: string) {
  return db.prepare("SELECT name FROM organizers WHERE key_hash = ?1 AND revoked_at IS NULL")
    .bind(await hashKey(key)).first<{ name: string }>();
}

const cookieOptions = (c: Context<Env>) => ({ path: "/api", secure: new URL(c.req.url).protocol === "https:" });
export const rememberKey = (c: Context<Env>, key: string) =>
  setCookie(c, COOKIE, key, { ...cookieOptions(c), httpOnly: true, sameSite: "Lax", maxAge: DAYS_180 });
export const forgetKey = (c: Context<Env>) => deleteCookie(c, COOKIE, cookieOptions(c));

export async function isOrganizer(c: Context<Env>) {
  if (c.env.DEMO_WRITES === "on") return true; // local development
  const key = getCookie(c, COOKIE);
  return key ? (await findOrganizer(c.env.DB, key)) !== null : false;
}

export const requireOrganizer = createMiddleware<Env>(async (c, next) => {
  if (await isOrganizer(c)) return next();
  return c.json({ error: "NOT_SIGNED_IN" }, 401);
});
