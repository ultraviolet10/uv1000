/**
 * Error convention: `override name = "XError" as const`, always wrapping the
 * original failure via `{ cause }`.
 */

/** A non-2xx HTTP response that survived all retries. Carries the status code. */
export class HttpError extends Error {
  override name = "HttpError" as const;

  constructor(
    message: string,
    readonly status: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

/** A request that never produced a response (timeout, DNS, connection reset) after all retries. */
export class HttpRequestError extends Error {
  override name = "HttpRequestError" as const;
}
