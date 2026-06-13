import { HttpError, HttpRequestError } from "./errors.js";

export { HttpError, HttpRequestError } from "./errors.js";

export interface RetryOptions {
  /** Number of RETRIES after the first attempt. 3 => up to 4 attempts total. */
  retries?: number;
  /** Base delay for the first backoff, doubled each retry. */
  minDelayMs?: number;
  /** Upper bound for any single backoff delay. */
  maxDelayMs?: number;
  /** Apply full jitter to the backoff (recommended for unattended loops). */
  jitter?: boolean;
}

export interface RequestOptions extends RequestInit {
  /** Per-attempt timeout. Each retry gets a fresh timeout. */
  timeoutMs?: number;
  retry?: RetryOptions;
  /** Decide which non-2xx statuses are worth retrying. Defaults to 429 and 5xx. */
  retryOnStatus?: (status: number) => boolean;
  /** Injectable sleep, for deterministic tests. Defaults to a real timer. */
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_RETRIES = 3;
const DEFAULT_MIN_DELAY_MS = 250;
const DEFAULT_MAX_DELAY_MS = 10_000;

const realSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

/** Parse a Retry-After header (delta-seconds or HTTP-date) into milliseconds, or undefined. */
export function parseRetryAfter(value: string | null, nowMs: number): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, date - nowMs);
}

/** Full-jitter exponential backoff: min(max, base * 2^attempt), optionally randomized down. */
export function backoffDelay(attempt: number, opts: Required<RetryOptions>): number {
  const exp = opts.minDelayMs * 2 ** attempt;
  const capped = Math.min(opts.maxDelayMs, exp);
  return opts.jitter ? Math.random() * capped : capped;
}

function resolveRetry(retry: RetryOptions | undefined): Required<RetryOptions> {
  return {
    retries: retry?.retries ?? DEFAULT_RETRIES,
    minDelayMs: retry?.minDelayMs ?? DEFAULT_MIN_DELAY_MS,
    maxDelayMs: retry?.maxDelayMs ?? DEFAULT_MAX_DELAY_MS,
    jitter: retry?.jitter ?? true,
  };
}

function withTimeout(signal: AbortSignal | null | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/**
 * fetch with per-attempt timeout, exponential backoff + jitter, and Retry-After
 * support. Resolves with the first 2xx Response. Throws HttpError on a final
 * non-2xx, or HttpRequestError when no response ever arrived.
 */
export async function request(
  input: string | URL,
  options: RequestOptions = {},
): Promise<Response> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retry,
    retryOnStatus,
    sleep = realSleep,
    ...init
  } = options;
  const retryOpts = resolveRetry(retry);
  const shouldRetry = retryOnStatus ?? isRetryableStatus;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retryOpts.retries; attempt++) {
    const hasAttemptsLeft = attempt < retryOpts.retries;
    try {
      const response = await fetch(input, { ...init, signal: withTimeout(init.signal, timeoutMs) });
      if (response.ok) return response;

      if (hasAttemptsLeft && shouldRetry(response.status)) {
        const retryAfter = parseRetryAfter(response.headers.get("retry-after"), Date.now());
        await sleep(retryAfter ?? backoffDelay(attempt, retryOpts));
        continue;
      }
      throw new HttpError(`${response.status} from ${String(input)}`, response.status);
    } catch (error) {
      if (error instanceof HttpError) throw error;
      lastError = error;
      if (!hasAttemptsLeft) break;
      await sleep(backoffDelay(attempt, retryOpts));
    }
  }
  throw new HttpRequestError(`request to ${String(input)} failed after retries`, {
    cause: lastError,
  });
}

/** request() plus JSON parsing. */
export async function requestJson<T>(
  input: string | URL,
  options: RequestOptions = {},
): Promise<T> {
  const response = await request(input, options);
  return (await response.json()) as T;
}

/** Bound concurrent calls to `concurrency`. Returns a wrapper that queues excess work. */
export function createLimiter(concurrency: number): <T>(fn: () => Promise<T>) => Promise<T> {
  let active = 0;
  const queue: Array<() => void> = [];
  const next = (): void => {
    active--;
    queue.shift()?.();
  };
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= concurrency) await new Promise<void>((resolve) => queue.push(resolve));
    active++;
    try {
      return await fn();
    } finally {
      next();
    }
  };
}

/**
 * Walk a cursor-paginated source. `fetchPage` receives the previous page's
 * cursor (undefined on the first call); `extract` returns this page's items and
 * the next cursor (undefined when exhausted).
 */
export async function* paginate<TPage, TItem>(
  fetchPage: (cursor: string | undefined) => Promise<TPage>,
  extract: (page: TPage) => { items: TItem[]; nextCursor: string | undefined },
): AsyncGenerator<TItem> {
  let cursor: string | undefined;
  do {
    const page = await fetchPage(cursor);
    const { items, nextCursor } = extract(page);
    yield* items;
    cursor = nextCursor;
  } while (cursor !== undefined);
}
