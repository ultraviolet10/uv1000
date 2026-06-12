import { intFromEnv } from "@repo/env";
import { z } from "zod";

const envSchema = z.object({
  /** SQLite database location; created on first run. */
  DATABASE_URL: z.string().default("./data/api.db"),
  /** Port the HTTP server listens on. */
  PORT: intFromEnv("3000"),
});

// Eager: the process crashes at import time on bad config, not mid-request.
export const env = envSchema.parse(process.env);
