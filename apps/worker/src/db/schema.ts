/**
 * Kysely table interfaces - keep in lockstep with migrations.
 *
 * The worker template ships the two tables every ingestion pipeline needs:
 *   - ingest_cursor: where each source left off (resume point).
 *   - outbox: staged rows pending publish, with a UNIQUE dedup_key so a crash
 *     between "staged" and "published" can never double-publish.
 */

export interface IngestCursorTable {
  /** Logical source name, e.g. "hyperliquid:fills". */
  source: string;
  /** Opaque resume token (timestamp, block, page cursor) understood by that source. */
  cursor: string;
  updated_at: string;
}

export interface OutboxTable {
  id: string;
  /** Stable identity of the row; a repeated dedup_key is ignored on insert. */
  dedup_key: string;
  /** Serialized payload to publish (e.g. a JSON row destined for Dune). */
  payload: string;
  created_at: string;
  /** ISO timestamp once published; null while pending. */
  published_at: string | null;
  attempts: number;
}

export interface Database {
  ingest_cursor: IngestCursorTable;
  outbox: OutboxTable;
}
