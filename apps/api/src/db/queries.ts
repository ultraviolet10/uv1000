import { sql, type Kysely } from "kysely";
import type { Database } from "./schema.js";

/**
 * Query layer — all Kysely query builders for this app live here, as plain
 * functions taking `db` first, e.g.:
 *
 *   export function getAppMeta(db: Kysely<Database>, key: string) {
 *     return db.selectFrom("app_meta").selectAll().where("key", "=", key).executeTakeFirst();
 *   }
 */

/** Cheapest possible round-trip — used by the health route. */
export async function ping(db: Kysely<Database>): Promise<boolean> {
  const result = await sql<{ ok: number }>`select 1 as ok`.execute(db);
  return result.rows[0]?.ok === 1;
}
