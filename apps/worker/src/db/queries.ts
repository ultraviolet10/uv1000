import type { Kysely } from "kysely";
import { nanoid } from "nanoid";
import type { Database, OutboxTable } from "./schema.js";

const nowIso = (): string => new Date().toISOString();

/** Read a source's resume cursor, or undefined if it has never run. */
export async function getCursor(db: Kysely<Database>, source: string): Promise<string | undefined> {
  const row = await db
    .selectFrom("ingest_cursor")
    .select("cursor")
    .where("source", "=", source)
    .executeTakeFirst();
  return row?.cursor;
}

/** Advance a source's resume cursor (upsert). */
export async function setCursor(
  db: Kysely<Database>,
  source: string,
  cursor: string,
  now: string = nowIso(),
): Promise<void> {
  await db
    .insertInto("ingest_cursor")
    .values({ source, cursor, updated_at: now })
    .onConflict((oc) => oc.column("source").doUpdateSet({ cursor, updated_at: now }))
    .execute();
}

/**
 * Stage a row for publishing. Idempotent: a repeated dedup_key is ignored, so
 * re-ingesting the same source window never double-publishes. Returns true if a
 * new row was staged.
 */
export async function enqueue(
  db: Kysely<Database>,
  dedupKey: string,
  payload: string,
  now: string = nowIso(),
): Promise<boolean> {
  const result = await db
    .insertInto("outbox")
    .values({
      id: nanoid(),
      dedup_key: dedupKey,
      payload,
      created_at: now,
      published_at: null,
      attempts: 0,
    })
    .onConflict((oc) => oc.column("dedup_key").doNothing())
    .executeTakeFirst();
  return (result.numInsertedOrUpdatedRows ?? 0n) > 0n;
}

/** Claim up to `limit` unpublished rows (oldest first), bumping their attempt count. */
export async function claimUnpublished(
  db: Kysely<Database>,
  limit: number,
): Promise<OutboxTable[]> {
  return db.transaction().execute(async (tx) => {
    const rows = await tx
      .selectFrom("outbox")
      .selectAll()
      .where("published_at", "is", null)
      .orderBy("created_at", "asc")
      .limit(limit)
      .execute();
    if (rows.length === 0) return rows;
    await tx
      .updateTable("outbox")
      .set((eb) => ({ attempts: eb("attempts", "+", 1) }))
      .where(
        "id",
        "in",
        rows.map((r) => r.id),
      )
      .execute();
    // Reflect the bump in the returned snapshot (the SELECT ran before the UPDATE).
    return rows.map((row) => ({ ...row, attempts: row.attempts + 1 }));
  });
}

/** Mark claimed rows as published once the sink has accepted them. */
export async function markPublished(
  db: Kysely<Database>,
  ids: string[],
  now: string = nowIso(),
): Promise<void> {
  if (ids.length === 0) return;
  await db.updateTable("outbox").set({ published_at: now }).where("id", "in", ids).execute();
}

/** Count rows still awaiting publish (for RunSummary / lag metrics). */
export async function countUnpublished(db: Kysely<Database>): Promise<number> {
  const row = await db
    .selectFrom("outbox")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("published_at", "is", null)
    .executeTakeFirstOrThrow();
  return Number(row.n);
}
