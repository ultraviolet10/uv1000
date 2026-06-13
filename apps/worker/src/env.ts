import { boolFromEnv, intFromEnv } from "@repo/env";
import { z } from "zod";

const envSchema = z.object({
  /** SQLite database location; created on first run. Holds cursors + the outbox. */
  DATABASE_URL: z.string().default("./data/worker.db"),
  /** Milliseconds between scheduled ticks in continuous mode. Ignored with --once. */
  TICK_INTERVAL_MS: intFromEnv("60000"),
  /** Max milliseconds to wait for an in-flight tick to finish during shutdown. */
  SHUTDOWN_GRACE_MS: intFromEnv("30000"),
  /** Run a single tick and exit (set by the --once flag; also overridable via env). */
  RUN_ONCE: boolFromEnv("false"),
});

// Eager: the process crashes at import time on bad config, not mid-tick.
export const env = envSchema.parse(process.env);
