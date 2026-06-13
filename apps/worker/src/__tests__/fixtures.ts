import { createDb } from "@repo/db";
import { runMigrations } from "@repo/db/migrate";
import type { Kysely } from "kysely";
import { nanoid } from "nanoid";
import { migrationFolder } from "../db/migrate.js";
import type { Database } from "../db/schema.js";
import type { SourceRecord } from "../run.js";

/**
 * In-memory database with the REAL migration chain applied. Callers own
 * `db.destroy()`.
 */
export async function setupDb(): Promise<Kysely<Database>> {
  const { db } = createDb<Database>(":memory:");
  await runMigrations(db, migrationFolder);
  return db;
}

/** Factory: `createTestX(overrides: Partial<X> = {})` with `...overrides` last. */
export function createTestSourceRecord(overrides: Partial<SourceRecord> = {}): SourceRecord {
  return {
    dedupKey: `dk-${nanoid(8)}`,
    payload: JSON.stringify({ sample: true }),
    ...overrides,
  };
}
