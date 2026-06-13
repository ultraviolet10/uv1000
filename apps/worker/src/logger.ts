import { createLogger } from "@repo/log";

/** Per-subsystem loggers. Add one per subsystem as the pipeline grows. */
export const log = {
  app: createLogger("worker"),
  run: createLogger("worker", "run"),
  db: createLogger("worker", "db"),
};
