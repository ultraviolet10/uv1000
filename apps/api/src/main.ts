import { serve } from "@hono/node-server";
import { createDb } from "@repo/db";
import { setupLogging } from "@repo/log";
import { Hono } from "hono";
import { migrate } from "./db/migrate.js";
import type { Database } from "./db/schema.js";
import { env } from "./env.js";
import { log } from "./logger.js";
import { healthRoutes } from "./routes/health.js";

async function main(): Promise<void> {
  await setupLogging("api");
  log.app.info("starting api (port {port}, db {db})", {
    port: env.PORT,
    db: env.DATABASE_URL,
  });

  const applied = await migrate();
  log.db.info("migrations: {count} applied", { count: applied.length });

  const { db } = createDb<Database>(env.DATABASE_URL);

  const app = new Hono();
  app.route("/", healthRoutes(db));

  const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
    log.app.info("listening on http://localhost:{port}", { port: info.port });
  });

  const shutdown = async (signal: string): Promise<void> => {
    log.app.info("received {signal}, shutting down", { signal });
    server.close();
    await db.destroy();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
