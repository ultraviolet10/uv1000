/**
 * Error convention: `override name = "XError" as const`, and always wrap the
 * original failure via `{ cause: originalError }`.
 */
export class ApiError extends Error {
  override name = "ApiError" as const;

  constructor(
    message: string,
    readonly status: number = 500,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

// Domain errors go here as the schema grows, e.g.:
// export class WidgetNotFoundError extends Error {
//   override name = "WidgetNotFoundError" as const;
// }
