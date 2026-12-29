import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { Bindings } from "./env";

const MIN_TOKEN_LENGTH = 32;

async function sha256(text: string) {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
}

// Hashing first makes both values the same length, and timingSafeEqual takes the
// same time wherever they differ, so the answer time gives nothing away.
async function sameSecret(a: string, b: string) {
  const [hashA, hashB] = await Promise.all([sha256(a), sha256(b)]);
  return crypto.subtle.timingSafeEqual(hashA, hashB);
}

async function hasSpikeToken(c: Context<{ Bindings: Bindings }>) {
  const expected = c.env.SPIKE_TOKEN ?? "";
  const given = c.req.header("x-spike-token") ?? "";
  return expected.length >= MIN_TOKEN_LENGTH && (await sameSecret(given, expected));
}

/**
 * Keeps demo write routes closed on the public site. They open only when
 * DEMO_WRITES is "on" (local development and tests) or with the secret spike
 * token. Everyone else gets the same answer as for a path that does not exist.
 */
export const requireDemoWrites = createMiddleware<{ Bindings: Bindings }>(async (c, next) => {
  if (c.env.DEMO_WRITES === "on" || (await hasSpikeToken(c))) return next();
  return c.notFound();
});

/** For the temporary spike routes: always needs the token, even when DEMO_WRITES is on. */
export const requireSpikeToken = createMiddleware<{ Bindings: Bindings }>(async (c, next) => {
  if (await hasSpikeToken(c)) return next();
  return c.notFound();
});
