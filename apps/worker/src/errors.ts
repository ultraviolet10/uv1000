/**
 * Error convention: `override name = "XError" as const`, and always wrap the
 * original failure via `{ cause: originalError }`.
 */
export class WorkerError extends Error {
  override name = "WorkerError" as const;
}

// Domain errors go here as the pipeline grows, e.g.:
// export class SourceUnavailableError extends Error {
//   override name = "SourceUnavailableError" as const;
// }
