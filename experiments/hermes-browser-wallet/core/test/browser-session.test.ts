import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, stat, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { BrowserSession } from "../src/browser-session.js";
import type { BrowserEngine, BrowserLaunchConfig } from "../src/types.js";
import { startFixtureServer, type FixtureServer } from "./fixtures/server.js";

const BROWSER = (process.env.TEST_BROWSER ?? "chromium") as BrowserEngine;

let server: FixtureServer;

before(async () => {
  server = await startFixtureServer();
});

after(async () => {
  await server.close();
});

async function makeOutputDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), "hermes-browser-"));
}

function makeConfig(
  outputDir: string,
  overrides: Partial<BrowserLaunchConfig> = {},
): BrowserLaunchConfig {
  return {
    cwd: outputDir,
    browserName: BROWSER,
    headless: true,
    isolated: true,
    outputDir,
    viewport: { width: 1280, height: 720 },
    videoSize: { width: 640, height: 480 },
    recordVideo: false,
    retention: {
      maxArtifacts: 50,
      maxBytes: 512 * 1024 * 1024,
      maxAgeDays: 7,
    },
    actionTimeoutMs: 5_000,
    navigationTimeoutMs: 10_000,
    ...overrides,
  };
}

test(
  "navigate + snapshot exposes Login page and interactive refs",
  { timeout: 10_000 },
  async () => {
    const outputDir = await makeOutputDir();
    const session = new BrowserSession(makeConfig(outputDir));
    try {
      await session.start();
      await session.navigate(server.url);
      const snapshot = await session.snapshot();

      assert.match(snapshot.text, /Login/);
      assert.match(snapshot.text, /Interactive elements:/);

      const hasTextbox = snapshot.refs.some((ref) => ref.role === "textbox");
      const hasButton = snapshot.refs.some((ref) => ref.role === "button");
      assert.ok(hasTextbox, "expected at least one textbox ref");
      assert.ok(hasButton, "expected at least one button ref");
    } finally {
      await session.stop();
      await rm(outputDir, { recursive: true, force: true });
    }
  },
);

test("type into email + click submit advances to Next page", { timeout: 10_000 }, async () => {
  const outputDir = await makeOutputDir();
  const session = new BrowserSession(makeConfig(outputDir));
  try {
    await session.start();
    await session.navigate(server.url);
    await session.snapshot();

    await session.type({ selector: "#email", text: "user@example.com" });
    await session.click({ selector: "#submit" });
    await session.waitFor({ text: "Next page" });

    const snapshot = await session.snapshot();
    assert.match(snapshot.text, /Next page/);
  } finally {
    await session.stop();
    await rm(outputDir, { recursive: true, force: true });
  }
});

test("console error 'clicked submit' is captured", { timeout: 10_000 }, async () => {
  const outputDir = await makeOutputDir();
  const session = new BrowserSession(makeConfig(outputDir));
  try {
    await session.start();
    await session.navigate(server.url);
    await session.snapshot();

    await session.click({ selector: "#submit" });
    await session.waitFor({ text: "Next page" });

    const messages = await session.consoleMessages("error", true);
    assert.match(messages.text, /clicked submit/);
  } finally {
    await session.stop();
    await rm(outputDir, { recursive: true, force: true });
  }
});

test("network requests include a 200 fetch to /api/data", { timeout: 10_000 }, async () => {
  const outputDir = await makeOutputDir();
  const session = new BrowserSession(makeConfig(outputDir));
  try {
    await session.start();
    await session.navigate(server.url);
    await session.snapshot();

    await session.click({ selector: "#submit" });
    await session.waitFor({ text: "Next page" });

    const network = await session.networkRequests(true);
    assert.match(network.text, /200/);
    assert.match(network.text, /\/api\/data/);
  } finally {
    await session.stop();
    await rm(outputDir, { recursive: true, force: true });
  }
});

test("tabs: opening a new tab, listing, selecting, and closing", { timeout: 10_000 }, async () => {
  const outputDir = await makeOutputDir();
  const session = new BrowserSession(makeConfig(outputDir));
  try {
    await session.start();
    await session.navigate(server.url);
    await session.snapshot();

    const clicked = await session.click({ selector: "a[aria-label='Open next tab']" });
    assert.match(clicked.text, /A new tab opened: \[1\]/);

    const list = await session.tabs("list");
    assert.match(list.text, /\[0\]/);
    assert.match(list.text, /\[1\]/);

    const selected = await session.tabs("select", 1);
    assert.match(selected.text, /Selected tab 1/);

    const closed = await session.tabs("close", 1);
    assert.match(closed.text, /Closed tab 1/);
  } finally {
    await session.stop();
    await rm(outputDir, { recursive: true, force: true });
  }
});

test("video recording produces a non-empty artifact", { timeout: 10_000 }, async () => {
  const outputDir = await makeOutputDir();
  const session = new BrowserSession(makeConfig(outputDir));
  try {
    await session.start();
    await session.startVideoRecording();
    await session.navigate(server.url);
    await session.snapshot();
    await session.click({ selector: "#submit" });
    await session.waitFor({ text: "Next page" });
    const stopped = await session.stopVideoRecording();

    const videos = stopped.details?.videos;
    assert.ok(Array.isArray(videos) && videos.length > 0, "expected at least one video artifact");
    const videoPath = videos[0] as string;
    const info = await stat(videoPath);
    assert.ok(info.size > 0, "expected video artifact to be non-empty");
  } finally {
    await session.stop();
    await rm(outputDir, { recursive: true, force: true });
  }
});

test(
  "runSummary finalizes video, includes snapshot, writes a non-empty file; cleanup runs",
  { timeout: 10_000 },
  async () => {
    const outputDir = await makeOutputDir();
    const session = new BrowserSession(makeConfig(outputDir, { recordVideo: true }));
    try {
      await session.start();
      await session.navigate(server.url);
      await session.snapshot();
      await session.click({ selector: "#submit" });
      await session.waitFor({ text: "Next page" });

      const summary = await session.runSummary({ finalizeVideo: true, includeSnapshot: true });
      assert.ok(summary.fullPath, "expected summary.fullPath");
      const info = await stat(summary.fullPath as string);
      assert.ok(info.size > 0, "expected summary file to be non-empty");

      const cleanup = await session.cleanupArtifacts();
      assert.match(cleanup.text, /artifact/i);
    } finally {
      await session.stop();
      await rm(outputDir, { recursive: true, force: true });
    }
  },
);
