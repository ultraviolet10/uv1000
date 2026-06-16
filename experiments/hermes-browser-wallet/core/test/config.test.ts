import { test } from "node:test";
import assert from "node:assert/strict";
import { getConfig } from "../src/config.js";

test("defaults with empty env", () => {
  const cfg = getConfig({});
  assert.equal(cfg.browser.browserName, "chromium");
  assert.equal(cfg.browser.headless, true);
  assert.equal(cfg.browser.isolated, true);
  assert.equal(cfg.browser.recordVideo, false);
  assert.deepEqual(cfg.browser.viewport, { width: 1440, height: 960 });
  assert.deepEqual(cfg.browser.videoSize, { width: 1440, height: 960 });
  assert.equal(cfg.browser.actionTimeoutMs, 5_000);
  assert.equal(cfg.browser.navigationTimeoutMs, 30_000);
  assert.equal(cfg.browser.retention.maxArtifacts, 50);
  assert.equal(cfg.browser.retention.maxBytes, 512 * 1024 * 1024);
  assert.equal(cfg.browser.retention.maxAgeDays, 7);
  assert.equal(cfg.walletDefaultChain, "mainnet");
  assert.equal(cfg.browser.cwd, process.cwd());
  assert.equal(cfg.browser.storageStatePath, undefined);
});

test("BROWSER_ENGINE override", () => {
  assert.equal(getConfig({ BROWSER_ENGINE: "firefox" }).browser.browserName, "firefox");
  assert.equal(getConfig({ BROWSER_ENGINE: "webkit" }).browser.browserName, "webkit");
  // chrome normalizes to chromium
  assert.equal(getConfig({ BROWSER_ENGINE: "chrome" }).browser.browserName, "chromium");
});

test("BROWSER_HEADLESS override", () => {
  assert.equal(getConfig({ BROWSER_HEADLESS: "false" }).browser.headless, false);
  assert.equal(getConfig({ BROWSER_HEADLESS: "0" }).browser.headless, false);
  assert.equal(getConfig({ BROWSER_HEADLESS: "true" }).browser.headless, true);
  assert.equal(getConfig({ BROWSER_HEADLESS: "1" }).browser.headless, true);
  // invalid falls back to default true
  assert.equal(getConfig({ BROWSER_HEADLESS: "maybe" }).browser.headless, true);
});

test("invalid BROWSER_VIEWPORT falls back to default", () => {
  assert.deepEqual(getConfig({ BROWSER_VIEWPORT: "not-a-viewport" }).browser.viewport, {
    width: 1440,
    height: 960,
  });
  assert.deepEqual(getConfig({ BROWSER_VIEWPORT: "800x600" }).browser.viewport, {
    width: 800,
    height: 600,
  });
});

test("BROWSER_STORAGE_STATE omitted when unset, present when set", () => {
  const unset = getConfig({});
  assert.equal("storageStatePath" in unset.browser, false);

  const empty = getConfig({ BROWSER_STORAGE_STATE: "" });
  assert.equal("storageStatePath" in empty.browser, false);

  const set = getConfig({ BROWSER_STORAGE_STATE: "/tmp/state.json" });
  assert.equal(set.browser.storageStatePath, "/tmp/state.json");
});

test("WORKSPACE_DIR respected for cwd", () => {
  const cfg = getConfig({ WORKSPACE_DIR: "/work/space" });
  assert.equal(cfg.browser.cwd, "/work/space");
  // outputDir resolves against the workspace dir
  assert.equal(cfg.browser.outputDir, "/work/space/.hermes/browser");

  // empty WORKSPACE_DIR falls back to process.cwd()
  assert.equal(getConfig({ WORKSPACE_DIR: "" }).browser.cwd, process.cwd());
});

test("WALLET_DEFAULT_CHAIN default and override", () => {
  assert.equal(getConfig({}).walletDefaultChain, "mainnet");
  assert.equal(getConfig({ WALLET_DEFAULT_CHAIN: "sepolia" }).walletDefaultChain, "sepolia");
});

test("WALLET_RPC_URL omitted when unset, present when set", () => {
  assert.equal("walletRpcUrl" in getConfig({}), false);
  assert.equal("walletRpcUrl" in getConfig({ WALLET_RPC_URL: "" }), false);
  assert.equal(
    getConfig({ WALLET_RPC_URL: "http://127.0.0.1:8545" }).walletRpcUrl,
    "http://127.0.0.1:8545",
  );
});

test("does not mutate the passed env object", () => {
  const env = { BROWSER_ENGINE: "firefox" };
  getConfig(env);
  assert.deepEqual(env, { BROWSER_ENGINE: "firefox" });
});
