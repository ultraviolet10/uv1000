import type { Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("ingest_cursor")
    .addColumn("source", "text", (col) => col.primaryKey())
    .addColumn("cursor", "text", (col) => col.notNull())
    .addColumn("updated_at", "text", (col) => col.notNull())
    .execute();

  await db.schema
    .createTable("outbox")
    .addColumn("id", "text", (col) => col.primaryKey())
    .addColumn("dedup_key", "text", (col) => col.notNull().unique())
    .addColumn("payload", "text", (col) => col.notNull())
    .addColumn("created_at", "text", (col) => col.notNull())
    .addColumn("published_at", "text")
    .addColumn("attempts", "integer", (col) => col.notNull().defaultTo(0))
    .execute();
}

// Migrations are additive-only; down is a documented no-op.
// To undo a migration, write a new forward migration.
export async function down(): Promise<void> {}
