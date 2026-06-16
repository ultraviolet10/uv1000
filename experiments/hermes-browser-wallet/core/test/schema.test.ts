import { test } from "node:test";
import assert from "node:assert/strict";
import Ajv from "ajv";
import { browserTools } from "../src/tools/browser-tools.js";
import { walletTools } from "../src/tools/wallet-tools.js";
import type { ToolDef } from "../src/tools/registry.js";

const allTools: ToolDef[] = [...browserTools, ...walletTools];

// Per-tool representative valid args and an invalid args object.
// invalid === undefined means the tool has no required fields (empty object schema
// or all-optional), so there is nothing to make invalid via "missing required"; we
// still exercise a wrong-type case where a known property exists.
const cases: Record<string, { valid: Record<string, unknown>; invalid?: Record<string, unknown> }> =
  {
    // browser
    browser_navigate: { valid: { url: "https://example.com" }, invalid: {} },
    browser_snapshot: { valid: { selector: "#main" }, invalid: { selector: 123 } },
    browser_click: { valid: { ref: "e1", button: "left" }, invalid: { ref: 5 } },
    browser_type: { valid: { text: "hello" }, invalid: {} },
    browser_press_key: { valid: { key: "Enter" }, invalid: {} },
    browser_wait_for: { valid: { timeMs: 100 }, invalid: { timeMs: "soon" } },
    browser_evaluate: { valid: { function: "() => document.title" }, invalid: {} },
    browser_console: { valid: { level: "error" }, invalid: { all: "yes" } },
    browser_network: { valid: { includeStatic: true }, invalid: { includeStatic: "yes" } },
    browser_screenshot: { valid: { fullPage: true }, invalid: { fullPage: "yes" } },
    browser_video_start: { valid: {} },
    browser_video_stop: { valid: {} },
    browser_video_status: { valid: {} },
    browser_run_summary: {
      valid: { captureScreenshot: true },
      invalid: { captureScreenshot: "yes" },
    },
    browser_tabs: { valid: { action: "list" }, invalid: {} },
    browser_close: { valid: {} },
    browser_status: { valid: {} },
    browser_reset: { valid: {} },
    browser_clean: { valid: {} },
    // wallet
    wallet_enable: { valid: { chain: "sepolia" }, invalid: { chain: 1 } },
    wallet_import: { valid: { privateKey: "0xabc" }, invalid: {} },
    wallet_generate: { valid: {} },
    wallet_status: { valid: {} },
    wallet_pending: { valid: {} },
    wallet_approve: { valid: { requestId: "req-1" }, invalid: {} },
    wallet_reject: { valid: { requestId: "req-1" }, invalid: {} },
  };

test("every tool name is present and unique across both arrays", () => {
  const names = allTools.map((t) => t.name);
  const unique = new Set(names);
  assert.equal(unique.size, names.length, `duplicate tool name(s): ${names.join(", ")}`);
  for (const t of allTools) {
    assert.ok(t.name && typeof t.name === "string", `tool missing name: ${JSON.stringify(t)}`);
  }
  // Every tool has a case entry.
  for (const name of names) {
    assert.ok(cases[name], `no test case defined for tool ${name}`);
  }
});

test("each inputSchema compiles, accepts valid args, rejects invalid args", () => {
  for (const def of allTools) {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(def.inputSchema);

    const c = cases[def.name];
    assert.ok(c, `no case for ${def.name}`);

    const okValid = validate(c.valid);
    assert.equal(
      okValid,
      true,
      `valid args rejected for ${def.name}: ${ajv.errorsText(validate.errors)}`,
    );

    if (c.invalid !== undefined) {
      const okInvalid = validate(c.invalid);
      assert.equal(okInvalid, false, `invalid args accepted for ${def.name}`);
    } else {
      // No required fields: empty object must be accepted.
      assert.equal(
        validate({}),
        true,
        `empty object rejected for ${def.name}: ${ajv.errorsText(validate.errors)}`,
      );
    }
  }
});
