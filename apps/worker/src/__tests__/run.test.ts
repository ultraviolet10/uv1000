import type { Kysely } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { countUnpublished, enqueue, getCursor } from "../db/queries.js";
import type { Database } from "../db/schema.js";
import { run } from "../run.js";
import { createTestSourceRecord, setupDb } from "./fixtures.js";

let db: Kysely<Database>;

beforeEach(async () => {
  db = await setupDb();
});

afterEach(async () => {
  await db.destroy();
});

describe("run", () => {
  it("returns a zeroed summary when there is nothing to do", async () => {
    const summary = await run({ db });
    expect(summary).toMatchObject({ pulled: 0, staged: 0, published: 0, pendingAfter: 0 });
    expect(summary.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("pulls, stages, advances the cursor, and drains to the sink", async () => {
    const records = [
      createTestSourceRecord({ dedupKey: "a" }),
      createTestSourceRecord({ dedupKey: "b" }),
    ];
    const summary = await run({
      db,
      pull: () => Promise.resolve({ records, nextCursor: "cursor-1" }),
    });
    expect(summary).toMatchObject({ pulled: 2, staged: 2, published: 2, pendingAfter: 0 });
    expect(await getCursor(db, "default")).toBe("cursor-1");
  });

  it("is idempotent: re-pulling the same window stages nothing new", async () => {
    const records = [createTestSourceRecord({ dedupKey: "a" })];
    const pull = (): Promise<{ records: typeof records; nextCursor?: string }> =>
      Promise.resolve({ records, nextCursor: "cursor-1" });
    await run({ db, pull });
    const second = await run({ db, pull });
    expect(second.staged).toBe(0);
    expect(second.published).toBe(0);
  });

  it("leaves rows unpublished when the sink throws (at-least-once)", async () => {
    await enqueue(db, "k1", "payload");
    await expect(
      run({ db, publish: () => Promise.reject(new Error("sink down")) }),
    ).rejects.toThrow("sink down");
    expect(await countUnpublished(db)).toBe(1);
  });
});
