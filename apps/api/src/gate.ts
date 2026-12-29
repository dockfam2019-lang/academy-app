import { createMiddleware } from "hono/factory";
import type { Bindings } from "./env";

/**
 * Keeps demo write routes closed on the public site. They open only when
 * DEMO_WRITES is "on" (local development and tests). Everyone else gets the
 * same answer as for a path that does not exist.
 */
export const requireDemoWrites = createMiddleware<{ Bindings: Bindings }>(async (c, next) => {
  if (c.env.DEMO_WRITES === "on") return next();
  return c.notFound();
});
