import { createDb } from "@repo/db";
import { runMigrations } from "@repo/db/migrate";
import type { Kysely } from "kysely";
import { nanoid } from "nanoid";
import { migrationFolder } from "../db/migrate.js";
import type { AppMetaTable, Database } from "../db/schema.js";

/**
 * In-memory database with the REAL migration chain applied - tests exercise
 * the same schema production gets. Callers own `db.destroy()`.
 */
export async function setupDb(): Promise<Kysely<Database>> {
  const { db } = createDb<Database>(":memory:");
  await runMigrations(db, migrationFolder);
  return db;
}

/**
 * Factory fixtures follow `createTestX(overrides: Partial<X> = {}): X`,
 * with `...overrides` last so callers can pin any field.
 */
export function createTestAppMeta(overrides: Partial<AppMetaTable> = {}): AppMetaTable {
  return {
    key: `key-${nanoid(8)}`,
    value: "test-value",
    ...overrides,
  };
}
