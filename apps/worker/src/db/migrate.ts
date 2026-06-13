import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { runMigrations } from "@repo/db/migrate";
import type { MigrationResult } from "kysely/migration";
import { env } from "../env.js";

/** Absolute path to this worker's migrations - also used by test fixtures. */
export const migrationFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "migrations",
);

/** Run this worker's pending migrations against the configured database. */
export function migrate(databaseUrl: string = env.DATABASE_URL): Promise<MigrationResult[]> {
  return runMigrations(databaseUrl, migrationFolder);
}

// Standalone entrypoint: `just worker-migrate` runs this file directly via tsx.
const isDirectRun =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  migrate()
    .then((results) => {
      if (results.length === 0) {
        console.log("migrations: nothing to apply");
      }
      for (const result of results) {
        console.log(`migrations: ${result.migrationName} -> ${result.status}`);
      }
    })
    .catch((error) => {
      console.error("migrations failed:", error);
      process.exit(1);
    });
}
