import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import type { Bindings } from "./env";
import { refuseOtherSites } from "./gate";
import { demoRoutes } from "./routes/demo";
import { eventRoutes } from "./routes/event";

const app = new Hono<{ Bindings: Bindings }>();

// Only for "npm run dev:api" + "npm run dev:web", where the page and the API
// run on different ports. When deployed they share one address, so this is off.
app.use("/api/*", async (c, next) => {
  const origin = c.env.DEV_CORS_ORIGIN;
  if (!origin) return next();
  return cors({ origin: [origin] })(c, next);
});

app.use("/api/*", refuseOtherSites);

const routes = app
  .get("/api/health", (c) => c.json({ ok: true, demoWrites: c.env.DEMO_WRITES === "on" }))
  .route("/api/demo", demoRoutes)
  .route("/api/event", eventRoutes);

app.notFound((c) => c.json({ error: "NOT_FOUND" }, 404));

// Details go to the server log only. The visitor gets a fixed message.
app.onError((error, c) => {
  // Hono throws this when a request is malformed, for example broken JSON.
  if (error instanceof HTTPException && error.status === 400) {
    return c.json({ error: "INVALID_REQUEST" }, 400);
  }
  console.error(error);
  return c.json({ error: "INTERNAL" }, 500);
});

export type AppType = typeof routes;
export default app;
