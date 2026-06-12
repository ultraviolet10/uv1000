import { createLogger } from "@repo/log";

/** Per-subsystem loggers. Add one per subsystem as the app grows. */
export const log = {
  app: createLogger("api"),
  http: createLogger("api", "http"),
  db: createLogger("api", "db"),
};
