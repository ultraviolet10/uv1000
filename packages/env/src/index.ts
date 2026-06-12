import { z } from "zod";

/**
 * Zod helpers for env var schemas. Defaults are strings matching .env file
 * syntax (everything in process.env is a string), then coerced.
 *
 * Usage:
 *   const envSchema = z.object({ PORT: intFromEnv("3000") });
 *   export const env = envSchema.parse(process.env);
 */

/** Integer env var, e.g. PORT=3000. */
export function intFromEnv(defaultValue: string) {
  return z
    .string()
    .default(defaultValue)
    .transform((raw, ctx) => {
      const value = Number.parseInt(raw, 10);
      if (Number.isNaN(value) || String(value) !== raw.trim()) {
        ctx.addIssue({ code: "custom", message: `expected an integer, got "${raw}"` });
        return z.NEVER;
      }
      return value;
    });
}

/** Float env var, e.g. THRESHOLD=0.75. */
export function floatFromEnv(defaultValue: string) {
  return z
    .string()
    .default(defaultValue)
    .transform((raw, ctx) => {
      const value = Number.parseFloat(raw);
      if (Number.isNaN(value)) {
        ctx.addIssue({ code: "custom", message: `expected a number, got "${raw}"` });
        return z.NEVER;
      }
      return value;
    });
}

/** Boolean env var, e.g. FEATURE_X=true. Accepts true/false/1/0 (case-insensitive). */
export function boolFromEnv(defaultValue: string) {
  return z
    .string()
    .default(defaultValue)
    .transform((raw, ctx) => {
      const normalized = raw.trim().toLowerCase();
      if (normalized === "true" || normalized === "1") return true;
      if (normalized === "false" || normalized === "0") return false;
      ctx.addIssue({ code: "custom", message: `expected a boolean, got "${raw}"` });
      return z.NEVER;
    });
}

/** Comma-separated list env var, e.g. ALLOWED_ORIGINS=a.com,b.com. */
export function csvFromEnv(defaultValue: string) {
  return z
    .string()
    .default(defaultValue)
    .transform((raw) =>
      raw
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item.length > 0),
    );
}
