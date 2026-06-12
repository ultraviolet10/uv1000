import { afterEach, describe, expect, it } from "vitest";
import type { Kysely } from "kysely";
import type { Database } from "../db/schema.js";
import { healthRoutes } from "../routes/health.js";
import { createTestAppMeta, setupDb } from "./fixtures.js";

describe("GET /health", () => {
  let db: Kysely<Database> | undefined;

  afterEach(async () => {
    await db?.destroy();
    db = undefined;
  });

  it("returns ok against a migrated database", async () => {
    db = await setupDb();
    const app = healthRoutes(db);

    const res = await app.request("/health");

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; uptime: number };
    expect(body.status).toBe("ok");
    expect(body.uptime).toBeGreaterThan(0);
  });

  it("fixtures round-trip through the real schema", async () => {
    db = await setupDb();
    const meta = createTestAppMeta({ value: "pinned" });

    await db.insertInto("app_meta").values(meta).execute();
    const row = await db
      .selectFrom("app_meta")
      .selectAll()
      .where("key", "=", meta.key)
      .executeTakeFirstOrThrow();

    expect(row.value).toBe("pinned");
  });
});
