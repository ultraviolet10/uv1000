import { promises as fs } from "node:fs";
import * as path from "node:path";
import type { Kysely } from "kysely";
import { FileMigrationProvider, Migrator, type MigrationResult } from "kysely/migration";
import { createDb } from "./index.js";
import { MigrationError } from "./errors.js";

/**
 * Run all pending migrations from `migrationFolder` (idempotent).
 *
 * Accepts either a database URL (opens the DB, migrates, closes it) or an
 * existing Kysely instance (caller keeps ownership - used by in-memory test
 * fixtures so they run the real migration chain).
 */
export async function runMigrations<T>(
  db: Kysely<T>,
  migrationFolder: string,
): Promise<MigrationResult[]>;
export async function runMigrations(
  databaseUrl: string,
  migrationFolder: string,
): Promise<MigrationResult[]>;
export async function runMigrations<T>(
  target: Kysely<T> | string,
  migrationFolder: string,
): Promise<MigrationResult[]> {
  const ownsDb = typeof target === "string";
  const db = ownsDb ? createDb<T>(target).db : target;

  try {
    const migrator = new Migrator({
      db,
      provider: new FileMigrationProvider({ fs, path, migrationFolder }),
    });

    const { error, results } = await migrator.migrateToLatest();

    if (error) {
      throw new MigrationError(`migration failed (folder: ${migrationFolder})`, { cause: error });
    }

    return results ?? [];
  } finally {
    if (ownsDb) {
      await db.destroy();
    }
  }
}
