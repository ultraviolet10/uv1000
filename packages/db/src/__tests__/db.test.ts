import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createDb } from "../index.js";
import { runMigrations } from "../migrate.js";

interface ThingsTable {
  id: string;
  label: string;
}

interface TestDatabase {
  things: ThingsTable;
}

const migrationFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "fixtures",
  "migrations",
);

describe("createDb + runMigrations", () => {
  it("migrates an in-memory database and round-trips a row", async () => {
    const { db } = createDb<TestDatabase>(":memory:");

    const results = await runMigrations(db, migrationFolder);
    expect(results).toHaveLength(1);
    expect(results[0]?.status).toBe("Success");

    await db.insertInto("things").values({ id: "t1", label: "first thing" }).execute();

    const row = await db
      .selectFrom("things")
      .selectAll()
      .where("id", "=", "t1")
      .executeTakeFirstOrThrow();

    expect(row.label).toBe("first thing");

    await db.destroy();
  });

  it("is idempotent — a second run applies nothing", async () => {
    const { db } = createDb<TestDatabase>(":memory:");

    await runMigrations(db, migrationFolder);
    const secondRun = await runMigrations(db, migrationFolder);

    expect(secondRun).toHaveLength(0);

    await db.destroy();
  });

  it("enforces foreign keys and applies pragmas", async () => {
    const { sqlite, db } = createDb<TestDatabase>(":memory:");

    const fk = sqlite.prepare("PRAGMA foreign_keys").get() as {
      foreign_keys: number;
    };
    expect(fk.foreign_keys).toBe(1);

    await db.destroy();
  });
});
