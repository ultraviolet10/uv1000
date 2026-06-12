import type { Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("app_meta")
    .addColumn("key", "text", (col) => col.primaryKey())
    .addColumn("value", "text", (col) => col.notNull())
    .execute();
}

// Migrations are additive-only; down is a documented no-op.
// To undo a migration, write a new forward migration.
export async function down(): Promise<void> {}
