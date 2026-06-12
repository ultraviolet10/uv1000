import { getFileSink } from "@logtape/file";
import { configure, getConsoleSink, getLogger, type Logger, type LogLevel } from "@logtape/logtape";

export type { Logger, LogLevel };

const LOG_LEVELS: readonly LogLevel[] = ["trace", "debug", "info", "warning", "error", "fatal"];

function resolveLevel(explicit: LogLevel | undefined): LogLevel {
  if (explicit) return explicit;
  const fromEnv = process.env["LOG_LEVEL"];
  if (fromEnv && (LOG_LEVELS as readonly string[]).includes(fromEnv)) {
    return fromEnv as LogLevel;
  }
  return "info";
}

export interface SetupLoggingOptions {
  /** Lowest level to emit. Defaults to LOG_LEVEL env var, then "info". */
  level?: LogLevel;
  /** Mirror logs to this file in addition to stdout. Defaults to LOG_FILE env var. */
  file?: string;
}

/**
 * Configure Logtape for an app. Call once, at the top of main().
 *
 * All loggers created with createLogger(appName, ...) flow to the console
 * (and a file, when configured). Logtape's own meta logger is capped at
 * "warning" so it stays quiet.
 */
export async function setupLogging(
  appName: string,
  options: SetupLoggingOptions = {},
): Promise<void> {
  const level = resolveLevel(options.level);
  const file = options.file ?? process.env["LOG_FILE"];
  const sinkNames = file ? ["console", "file"] : ["console"];

  await configure({
    sinks: {
      console: getConsoleSink(),
      ...(file ? { file: getFileSink(file) } : {}),
    },
    loggers: [
      { category: [appName], lowestLevel: level, sinks: sinkNames },
      { category: ["logtape", "meta"], lowestLevel: "warning", sinks: ["console"] },
    ],
  });
}

/**
 * Get a namespaced logger, e.g. createLogger("api", "db").
 * The first segment must match the appName passed to setupLogging.
 */
export function createLogger(...category: string[]): Logger {
  return getLogger(category);
}
