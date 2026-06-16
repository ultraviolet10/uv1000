import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseViewport,
  parsePositiveInt,
  parsePositiveBytes,
  normalizeBrowserName,
  truncateText,
  formatBytes,
  resolveOutputDir,
} from "../src/utils.js";

const FALLBACK_VIEWPORT = { width: 1440, height: 960 };

test("parseViewport", () => {
  const cases: Array<{ input: string | undefined; expected: { width: number; height: number } }> = [
    { input: "1440x960", expected: { width: 1440, height: 960 } },
    { input: " 800x600 ", expected: { width: 800, height: 600 } },
    { input: "1920X1080", expected: { width: 1920, height: 1080 } },
    { input: "bad", expected: FALLBACK_VIEWPORT },
    { input: "1440x", expected: FALLBACK_VIEWPORT },
    { input: "x960", expected: FALLBACK_VIEWPORT },
    { input: "", expected: FALLBACK_VIEWPORT },
    { input: undefined, expected: FALLBACK_VIEWPORT },
  ];
  for (const { input, expected } of cases) {
    assert.deepEqual(parseViewport(input, FALLBACK_VIEWPORT), expected, `input=${String(input)}`);
  }
});

test("parsePositiveInt", () => {
  const cases: Array<{ input: string | undefined; fallback: number; expected: number }> = [
    { input: "42", fallback: 7, expected: 42 },
    { input: " 10 ", fallback: 7, expected: 10 },
    { input: "0", fallback: 7, expected: 7 },
    { input: "-5", fallback: 7, expected: 7 },
    { input: "abc", fallback: 7, expected: 7 },
    { input: "", fallback: 7, expected: 7 },
    { input: undefined, fallback: 7, expected: 7 },
  ];
  for (const { input, fallback, expected } of cases) {
    assert.equal(parsePositiveInt(input, fallback), expected, `input=${String(input)}`);
  }
});

test("parsePositiveBytes", () => {
  const cases: Array<{ input: string | undefined; fallback: number; expected: number }> = [
    { input: "512", fallback: 1, expected: 512 },
    { input: "512b", fallback: 1, expected: 512 },
    { input: "1kb", fallback: 1, expected: 1024 },
    { input: "512mb", fallback: 1, expected: 512 * 1024 * 1024 },
    { input: "1gb", fallback: 1, expected: 1024 * 1024 * 1024 },
    { input: " 2MB ", fallback: 1, expected: 2 * 1024 * 1024 },
    { input: "bad", fallback: 99, expected: 99 },
    { input: "12tb", fallback: 99, expected: 99 },
    { input: "", fallback: 99, expected: 99 },
    { input: undefined, fallback: 99, expected: 99 },
  ];
  for (const { input, fallback, expected } of cases) {
    assert.equal(parsePositiveBytes(input, fallback), expected, `input=${String(input)}`);
  }
});

test("normalizeBrowserName", () => {
  const cases: Array<{ input: string | undefined; expected: string }> = [
    { input: "firefox", expected: "firefox" },
    { input: "webkit", expected: "webkit" },
    { input: "chromium", expected: "chromium" },
    { input: "chrome", expected: "chromium" },
    { input: "edge", expected: "chromium" },
    { input: "", expected: "chromium" },
    { input: undefined, expected: "chromium" },
  ];
  for (const { input, expected } of cases) {
    assert.equal(normalizeBrowserName(input), expected, `input=${String(input)}`);
  }
});

test("truncateText short passes through", () => {
  const text = "line1\nline2\nline3";
  const result = truncateText(text);
  assert.equal(result.truncated, false);
  assert.equal(result.text, text);
});

test("truncateText over maxLines gets truncated flag + suffix", () => {
  const text = Array.from({ length: 50 }, (_, i) => `line${i}`).join("\n");
  const result = truncateText(text, 32 * 1024, 10);
  assert.equal(result.truncated, true);
  assert.match(result.text, /\[Output truncated\. Use saved artifact for the full result\.\]$/);
  // first 10 lines retained
  assert.ok(result.text.startsWith("line0\n"));
  assert.ok(!result.text.includes("line11"));
});

test("truncateText over maxBytes gets truncated flag + suffix", () => {
  const text = "x".repeat(5000);
  const result = truncateText(text, 1024, 400);
  assert.equal(result.truncated, true);
  assert.match(result.text, /\[Output truncated\. Use saved artifact for the full result\.\]$/);
  assert.ok(Buffer.byteLength(result.text, "utf8") < 5000);
});

test("formatBytes", () => {
  const cases: Array<{ input: number; expected: string }> = [
    { input: 0, expected: "0B" },
    { input: 512, expected: "512B" },
    { input: 1024, expected: "1.0KB" },
    { input: 1536, expected: "1.5KB" },
    { input: 1024 * 1024, expected: "1.0MB" },
    { input: Math.round(1.5 * 1024 * 1024), expected: "1.5MB" },
    { input: 1024 * 1024 * 1024, expected: "1.0GB" },
    { input: 2 * 1024 * 1024 * 1024, expected: "2.0GB" },
  ];
  for (const { input, expected } of cases) {
    assert.equal(formatBytes(input), expected, `input=${input}`);
  }
});

test("resolveOutputDir", () => {
  assert.equal(resolveOutputDir("/home/user"), "/home/user/.pi/browser");
  assert.equal(resolveOutputDir("/home/user", ".custom/out"), "/home/user/.custom/out");
  assert.equal(resolveOutputDir("/home/user", "/abs/out"), "/abs/out");
});
