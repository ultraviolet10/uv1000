import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildRegistry, type ToolDeps } from "../src/tools/registry.js";
import { WalletCore } from "../src/wallet-core.js";
import type { BrowserSession } from "../src/browser-session.js";

const EXPECTED_BROWSER = [
  "browser_navigate",
  "browser_snapshot",
  "browser_click",
  "browser_type",
  "browser_press_key",
  "browser_wait_for",
  "browser_evaluate",
  "browser_console",
  "browser_network",
  "browser_screenshot",
  "browser_video_start",
  "browser_video_stop",
  "browser_video_status",
  "browser_run_summary",
  "browser_tabs",
  "browser_close",
];

const EXPECTED_FOLDED = ["browser_status", "browser_reset", "browser_clean"];

const EXPECTED_WALLET = [
  "wallet_enable",
  "wallet_import",
  "wallet_generate",
  "wallet_status",
  "wallet_pending",
  "wallet_approve",
  "wallet_reject",
];

const ALL_EXPECTED = [...EXPECTED_BROWSER, ...EXPECTED_FOLDED, ...EXPECTED_WALLET];

// Stub deps. getSession throws if called; tests that must NOT launch a browser
// flip the flag and assert it stays false.
function makeDeps(overrides: Partial<ToolDeps> & { onGetSession?: () => void } = {}): ToolDeps {
  const { onGetSession, ...rest } = overrides;
  return {
    getSession: async () => {
      onGetSession?.();
      // Minimal fake; only methods used by tools that don't launch a browser.
      const fake = {} as unknown as BrowserSession;
      return fake;
    },
    resetSession: async () => {},
    cleanSession: async () => "cleaned",
    statusText: () => "Browser: idle",
    wallet: new WalletCore("mainnet"),
    ...rest,
  };
}

test("list() returns all expected tool names with non-empty inputSchema objects", () => {
  const registry = buildRegistry();
  const tools = registry.list();
  const names = tools.map((t) => t.name).sort();

  assert.equal(
    tools.length,
    ALL_EXPECTED.length,
    `expected ${ALL_EXPECTED.length} tools, got ${tools.length}`,
  );
  assert.deepEqual(names, [...ALL_EXPECTED].sort());

  for (const t of tools) {
    assert.ok(
      t.inputSchema && typeof t.inputSchema === "object",
      `${t.name} inputSchema must be an object`,
    );
    const schema = t.inputSchema as { type?: unknown; properties?: unknown };
    assert.equal(schema.type, "object", `${t.name} inputSchema.type must be "object"`);
    assert.ok(
      typeof schema.properties === "object" && schema.properties !== null,
      `${t.name} must carry a properties object`,
    );
  }
});

test("list() exposes MCP annotations on every tool", () => {
  const registry = buildRegistry();
  const tools = registry.list();

  for (const t of tools) {
    assert.ok(
      t.annotations && typeof t.annotations === "object",
      `${t.name} must carry annotations`,
    );
    assert.equal(
      typeof t.annotations.readOnlyHint,
      "boolean",
      `${t.name} annotations.readOnlyHint must be a boolean`,
    );
    if (t.annotations.readOnlyHint === false) {
      assert.equal(
        typeof t.annotations.destructiveHint,
        "boolean",
        `${t.name} (mutating) must declare destructiveHint`,
      );
    }
  }

  const byName = new Map(tools.map((t) => [t.name, t.annotations!]));

  // Representative read-only tool: safe to fast-path, never mutates.
  const walletStatus = byName.get("wallet_status")!;
  assert.equal(walletStatus.readOnlyHint, true);
  assert.equal(walletStatus.openWorldHint, false);

  // Representative destructive tool: can sign and send real transactions.
  const walletApprove = byName.get("wallet_approve")!;
  assert.equal(walletApprove.readOnlyHint, false);
  assert.equal(walletApprove.destructiveHint, true);
  assert.equal(walletApprove.openWorldHint, true);

  // wallet_approve is the only destructive tool.
  const destructive = tools
    .filter((t) => t.annotations?.destructiveHint === true)
    .map((t) => t.name);
  assert.deepEqual(destructive, ["wallet_approve"]);
});

test("call(browser_status) returns text, no isError, without launching a browser", async () => {
  const registry = buildRegistry();
  let launched = false;
  const deps = makeDeps({
    onGetSession: () => {
      launched = true;
    },
    statusText: () => "Browser: idle",
  });

  const r = await registry.call("browser_status", {}, deps);

  assert.equal(launched, false, "browser_status must not launch a browser");
  assert.equal(r.isError, undefined);
  assert.ok(typeof r.text === "string" && r.text.length > 0);
  assert.equal(r.text, "Browser: idle");
});

test("call(unknown tool) returns isError", async () => {
  const registry = buildRegistry();
  const deps = makeDeps();

  const r = await registry.call("does_not_exist", {}, deps);

  assert.equal(r.isError, true);
  assert.match(r.text, /Unknown tool/);
});

test("call(browser_navigate) with missing url is rejected by Ajv before handler runs", async () => {
  const registry = buildRegistry();
  let launched = false;
  const deps = makeDeps({
    onGetSession: () => {
      launched = true;
    },
  });

  const r = await registry.call("browser_navigate", {}, deps);

  assert.equal(r.isError, true);
  assert.equal(launched, false, "validation must reject before getSession is invoked");
  assert.match(r.text, /Invalid arguments/);
});

// 1x1 transparent PNG.
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

function makeScreenshotDeps(screenshotPath: string): ToolDeps {
  return makeDeps({
    getSession: async () => {
      const fake = {
        screenshot: async () => ({
          text: `Saved screenshot to ${screenshotPath}`,
          details: { path: screenshotPath },
        }),
      } as unknown as BrowserSession;
      return fake;
    },
  });
}

test("call(browser_screenshot) returns text path plus a valid base64 png image block", async () => {
  const dir = await mkdtemp(join(tmpdir(), "hermes-shot-"));
  const path = join(dir, "shot.png");
  await writeFile(path, TINY_PNG);

  const registry = buildRegistry();
  const r = await registry.call("browser_screenshot", {}, makeScreenshotDeps(path));

  assert.equal(r.isError, undefined);
  assert.match(r.text, /Saved screenshot to /);
  assert.ok(r.images && r.images.length === 1, "must carry one image block");
  const img = r.images![0]!;
  assert.equal(img.mimeType, "image/png");
  const decoded = Buffer.from(img.data, "base64");
  assert.deepEqual(decoded, TINY_PNG, "image data must round-trip to the file bytes");
  // PNG magic bytes.
  assert.deepEqual([...decoded.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
});

test("call(browser_screenshot) skips the image block for files over 1 MiB", async () => {
  const dir = await mkdtemp(join(tmpdir(), "hermes-shot-big-"));
  const path = join(dir, "big.png");
  await writeFile(path, Buffer.alloc(1024 * 1024 + 1));

  const registry = buildRegistry();
  const r = await registry.call("browser_screenshot", {}, makeScreenshotDeps(path));

  assert.equal(r.isError, undefined);
  assert.equal(r.images, undefined, "oversized screenshot must not inline an image");
  assert.match(r.text, /Inline image omitted/);
});

test("call(wallet_status) returns JSON text and structured, no browser", async () => {
  const registry = buildRegistry();
  let launched = false;
  const deps = makeDeps({
    onGetSession: () => {
      launched = true;
    },
  });

  const r = await registry.call("wallet_status", {}, deps);

  assert.equal(launched, false, "wallet_status must not launch a browser");
  assert.equal(r.isError, undefined);
  assert.ok(r.structured && typeof r.structured === "object", "structured must be present");
  // text is JSON.stringify of the same status object.
  const parsed = JSON.parse(r.text);
  assert.equal(typeof parsed, "object");
  assert.equal(parsed.enabled, false);
  assert.deepEqual(parsed, r.structured);
});
