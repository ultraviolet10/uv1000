/**
 * Kysely table interfaces - keep in lockstep with migrations.
 * One interface per table, plus the Database aggregate.
 */

export interface AppMetaTable {
  key: string;
  value: string;
}

export interface Database {
  app_meta: AppMetaTable;
}
