import { test } from "node:test";
import assert from "node:assert/strict";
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
