import { afterEach, describe, expect, it, vi } from "vitest";
import {
  backoffDelay,
  createLimiter,
  HttpError,
  HttpRequestError,
  paginate,
  parseRetryAfter,
  request,
  requestJson,
} from "../index.js";

const noSleep = (): Promise<void> => Promise.resolve();

function mockFetch(responses: Array<Response | Error>): ReturnType<typeof vi.fn> {
  let call = 0;
  const fn = vi.fn(() => {
    const next = responses[Math.min(call, responses.length - 1)];
    call++;
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parseRetryAfter", () => {
  it("reads delta-seconds", () => {
    expect(parseRetryAfter("2", 0)).toBe(2000);
  });
  it("reads an HTTP date relative to now", () => {
    const now = Date.parse("2026-01-01T00:00:00Z");
    expect(parseRetryAfter("Thu, 01 Jan 2026 00:00:05 GMT", now)).toBe(5000);
  });
  it("returns undefined for missing or garbage values", () => {
    expect(parseRetryAfter(null, 0)).toBeUndefined();
    expect(parseRetryAfter("soon", 0)).toBeUndefined();
  });
});

describe("backoffDelay", () => {
  it("doubles and caps without jitter", () => {
    const opts = { retries: 3, minDelayMs: 100, maxDelayMs: 1000, jitter: false };
    expect(backoffDelay(0, opts)).toBe(100);
    expect(backoffDelay(1, opts)).toBe(200);
    expect(backoffDelay(4, opts)).toBe(1000);
  });
});

describe("request", () => {
  it("retries a 500 then returns the 200", async () => {
    const fetchMock = mockFetch([
      new Response("", { status: 500 }),
      new Response("ok", { status: 200 }),
    ]);
    const res = await request("https://x.test", { sleep: noSleep, retry: { jitter: false } });
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 400 and throws HttpError with the status", async () => {
    const fetchMock = mockFetch([new Response("", { status: 400 })]);
    await expect(request("https://x.test", { sleep: noSleep })).rejects.toMatchObject({
      name: "HttpError",
      status: 400,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("honors Retry-After on a 429", async () => {
    mockFetch([
      new Response("", { status: 429, headers: { "retry-after": "3" } }),
      new Response("ok", { status: 200 }),
    ]);
    const delays: number[] = [];
    const res = await request("https://x.test", {
      sleep: (ms) => {
        delays.push(ms);
        return Promise.resolve();
      },
    });
    expect(res.status).toBe(200);
    expect(delays).toEqual([3000]);
  });

  it("throws HttpRequestError when no response ever arrives", async () => {
    mockFetch([new Error("ECONNRESET")]);
    await expect(
      request("https://x.test", { sleep: noSleep, retry: { retries: 1, jitter: false } }),
    ).rejects.toBeInstanceOf(HttpRequestError);
  });

  it("gives up after the configured retries", async () => {
    const fetchMock = mockFetch([new Response("", { status: 503 })]);
    await expect(
      request("https://x.test", { sleep: noSleep, retry: { retries: 2, jitter: false } }),
    ).rejects.toBeInstanceOf(HttpError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe("requestJson", () => {
  it("parses the JSON body", async () => {
    mockFetch([new Response(JSON.stringify({ ok: true }), { status: 200 })]);
    await expect(
      requestJson<{ ok: boolean }>("https://x.test", { sleep: noSleep }),
    ).resolves.toEqual({
      ok: true,
    });
  });
});

describe("createLimiter", () => {
  it("never runs more than `concurrency` tasks at once", async () => {
    const limit = createLimiter(2);
    let active = 0;
    let peak = 0;
    const task = async (): Promise<void> => {
      active++;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active--;
    };
    await Promise.all(Array.from({ length: 6 }, () => limit(task)));
    expect(peak).toBeLessThanOrEqual(2);
  });
});

describe("paginate", () => {
  it("yields items across pages until the cursor is exhausted", async () => {
    const pages: Record<string, { items: number[]; next?: string }> = {
      start: { items: [1, 2], next: "p2" },
      p2: { items: [3], next: undefined },
    };
    const seen: number[] = [];
    for await (const item of paginate(
      (cursor) => Promise.resolve(pages[cursor ?? "start"]!),
      (page) => ({ items: page.items, nextCursor: page.next }),
    )) {
      seen.push(item);
    }
    expect(seen).toEqual([1, 2, 3]);
  });
});
