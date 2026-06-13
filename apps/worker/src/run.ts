import type { Kysely } from "kysely";
import type { Database } from "./db/schema.js";
import {
  claimUnpublished,
  countUnpublished,
  enqueue,
  getCursor,
  markPublished,
  setCursor,
} from "./db/queries.js";

/** One row pulled from the source, ready to stage. */
export interface SourceRecord {
  /** Stable identity so re-ingesting the same window is idempotent. */
  dedupKey: string;
  payload: string;
}

/** Emitted once per tick - log it, and use it for lag/alerting. */
export interface RunSummary {
  pulled: number;
  staged: number;
  published: number;
  pendingAfter: number;
  durationMs: number;
}

export interface RunDeps {
  db: Kysely<Database>;
  /** Logical source name for the resume cursor. */
  source?: string;
  /** Max rows to publish per tick. */
  batchSize?: number;
  /**
   * Pull new records since `cursor`. The template default pulls nothing; a real
   * pipeline (e.g. hip4-dune) injects a Hyperliquid client here.
   */
  pull?: (cursor: string | undefined) => Promise<{ records: SourceRecord[]; nextCursor?: string }>;
  /**
   * Publish claimed payloads to the sink. The template default accepts them; a
   * real pipeline injects a Dune client here. Throw to leave rows unpublished
   * for the next tick (at-least-once).
   */
  publish?: (payloads: string[]) => Promise<void>;
  now?: () => string;
}

const emptyPull = (): Promise<{ records: SourceRecord[]; nextCursor?: string }> =>
  Promise.resolve({ records: [] });

/**
 * One pipeline tick: pull from the source, stage to the outbox (idempotent),
 * advance the cursor, then drain a batch of the outbox to the sink. Returns a
 * RunSummary. Safe to call repeatedly; a crash mid-tick re-publishes at most the
 * claimed-but-unmarked batch, deduped by dedup_key.
 */
export async function run(deps: RunDeps): Promise<RunSummary> {
  const { db, source = "default", batchSize = 500, pull = emptyPull, publish, now } = deps;
  const start = performance.now();

  const cursor = await getCursor(db, source);
  const { records, nextCursor } = await pull(cursor);

  let staged = 0;
  for (const record of records) {
    if (await enqueue(db, record.dedupKey, record.payload, now?.())) staged++;
  }
  if (nextCursor !== undefined) await setCursor(db, source, nextCursor, now?.());

  const claimed = await claimUnpublished(db, batchSize);
  if (claimed.length > 0) {
    if (publish) await publish(claimed.map((row) => row.payload));
    await markPublished(
      db,
      claimed.map((row) => row.id),
      now?.(),
    );
  }

  return {
    pulled: records.length,
    staged,
    published: claimed.length,
    pendingAfter: await countUnpublished(db),
    durationMs: Math.round(performance.now() - start),
  };
}
