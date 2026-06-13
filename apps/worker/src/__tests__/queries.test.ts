import type { Kysely } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  claimUnpublished,
  countUnpublished,
  enqueue,
  getCursor,
  markPublished,
  setCursor,
} from "../db/queries.js";
import type { Database } from "../db/schema.js";
import { setupDb } from "./fixtures.js";

let db: Kysely<Database>;

beforeEach(async () => {
  db = await setupDb();
});

afterEach(async () => {
  await db.destroy();
});

describe("cursor", () => {
  it("returns undefined before any run and upserts thereafter", async () => {
    expect(await getCursor(db, "src")).toBeUndefined();
    await setCursor(db, "src", "c1");
    expect(await getCursor(db, "src")).toBe("c1");
    await setCursor(db, "src", "c2");
    expect(await getCursor(db, "src")).toBe("c2");
  });
});

describe("outbox", () => {
  it("stages a new dedup_key and ignores a repeat", async () => {
    expect(await enqueue(db, "k1", "payload")).toBe(true);
    expect(await enqueue(db, "k1", "payload-again")).toBe(false);
    expect(await countUnpublished(db)).toBe(1);
  });

  it("claims oldest-first, bumps attempts, and marks published", async () => {
    await enqueue(db, "k1", "a", "2026-01-01T00:00:00.000Z");
    await enqueue(db, "k2", "b", "2026-01-02T00:00:00.000Z");

    const claimed = await claimUnpublished(db, 10);
    expect(claimed.map((r) => r.dedup_key)).toEqual(["k1", "k2"]);
    expect(claimed.every((r) => r.attempts === 1)).toBe(true);

    await markPublished(
      db,
      claimed.map((r) => r.id),
    );
    expect(await countUnpublished(db)).toBe(0);
  });

  it("respects the claim limit", async () => {
    await enqueue(db, "k1", "a");
    await enqueue(db, "k2", "b");
    const claimed = await claimUnpublished(db, 1);
    expect(claimed).toHaveLength(1);
    expect(await countUnpublished(db)).toBe(2);
  });
});
