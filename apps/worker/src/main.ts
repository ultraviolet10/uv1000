import { createDb } from "@repo/db";
import { setupLogging } from "@repo/log";
import type { Kysely } from "kysely";
import { migrate } from "./db/migrate.js";
import type { Database } from "./db/schema.js";
import { env } from "./env.js";
import { log } from "./logger.js";
import { run, type RunSummary } from "./run.js";

interface WorkerState {
  db: Kysely<Database>;
  stopping: boolean;
  inFlight: Promise<RunSummary> | undefined;
  timer: ReturnType<typeof setInterval> | undefined;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Run one tick. In --once mode a failure rethrows (exit non-zero); continuous mode logs and survives. */
async function runTick(state: WorkerState, once: boolean): Promise<void> {
  if (state.stopping || state.inFlight) return;
  state.inFlight = run({ db: state.db });
  try {
    const summary = await state.inFlight;
    log.run.info("run complete {summary}", { summary });
  } catch (error) {
    log.run.error("run failed: {error}", { error });
    if (once) throw error;
  } finally {
    state.inFlight = undefined;
  }
}

/** Stop scheduling, let the in-flight tick finish within a bounded grace, then close the db. */
async function gracefulShutdown(state: WorkerState, signal: string): Promise<void> {
  if (state.stopping) return;
  state.stopping = true;
  log.app.info("received {signal}, draining (grace {grace}ms)", {
    signal,
    grace: env.SHUTDOWN_GRACE_MS,
  });
  if (state.timer) clearInterval(state.timer);
  if (state.inFlight) await Promise.race([state.inFlight, sleep(env.SHUTDOWN_GRACE_MS)]);
  await state.db.destroy();
  process.exit(0);
}

async function main(): Promise<void> {
  await setupLogging("worker");
  const once = env.RUN_ONCE || process.argv.includes("--once");
  log.app.info("starting worker (db {db}, once {once})", { db: env.DATABASE_URL, once });

  const applied = await migrate();
  log.db.info("migrations: {count} applied", { count: applied.length });

  const { db } = createDb<Database>(env.DATABASE_URL);
  const state: WorkerState = { db, stopping: false, inFlight: undefined, timer: undefined };

  process.on("SIGINT", () => void gracefulShutdown(state, "SIGINT"));
  process.on("SIGTERM", () => void gracefulShutdown(state, "SIGTERM"));

  if (once) {
    await runTick(state, true);
    await db.destroy();
    return;
  }

  state.timer = setInterval(() => void runTick(state, false), env.TICK_INTERVAL_MS);
  await runTick(state, false);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
