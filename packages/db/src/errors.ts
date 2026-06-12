export class DatabaseError extends Error {
  override name = "DatabaseError" as const;
}

export class MigrationError extends Error {
  override name = "MigrationError" as const;
}
