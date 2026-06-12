import { Hono } from "hono";
import type { Kysely } from "kysely";
import { ping } from "../db/queries.js";
import type { Database } from "../db/schema.js";

/** Health route factory — takes its dependencies explicitly (no globals). */
export function healthRoutes(db: Kysely<Database>) {
  return new Hono().get("/health", async (c) => {
    // Touch the database so "ok" reflects real readiness, not just liveness.
    const ok = await ping(db);
    return c.json({ status: ok ? "ok" : "degraded", uptime: process.uptime() });
  });
}
