import { test } from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";
import { WalletCore, formatWalletRequest } from "../src/wallet-core.js";
import type { Page } from "playwright";

// Well-known Anvil/Hardhat account #0 private key (offline derivation only).
const KNOWN_PK = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const KNOWN_ADDRESS = privateKeyToAccount(KNOWN_PK).address;

// installWalletProvider only touches exposeFunction + addInitScript.
const fakePage = {
  exposeFunction: async () => {},
  addInitScript: async () => {},
} as unknown as Page;

test("status() before enable -> { enabled:false, pending:[] }", () => {
  const core = new WalletCore("mainnet");
  assert.deepEqual(core.status(), { enabled: false, pending: [] });
  core.cleanup();
});

test("importKey/generate THROW before enable", () => {
  const core = new WalletCore("mainnet");
  assert.throws(() => core.importKey(KNOWN_PK), /Wallet not enabled/);
  assert.throws(() => core.generate(), /Wallet not enabled/);
  core.cleanup();
});

test("enable then importKey -> status().address matches", async () => {
  const core = new WalletCore("mainnet");
  const enabled = await core.enable(fakePage);
  assert.ok(enabled.sessionId);
  assert.equal(enabled.chainName, "Ethereum");

  const { address } = core.importKey(KNOWN_PK);
  assert.equal(address, KNOWN_ADDRESS);

  const status = core.status();
  assert.equal(status.enabled, true);
  assert.equal(status.address, KNOWN_ADDRESS);
  assert.equal(status.connected, false);
  assert.equal(status.chainId, 1);
  assert.deepEqual(status.pending, []);
  core.cleanup();
});

test("enable(chain='foundry') resolves the local anvil chain (31337)", async () => {
  const core = new WalletCore("mainnet");
  const enabled = await core.enable(fakePage, "foundry");
  assert.equal(enabled.chainName, "Foundry");
  core.importKey(KNOWN_PK);
  assert.equal(core.status().chainId, 31337);
  core.cleanup();
});

test("constructor accepts a default RPC URL and still enables", async () => {
  const core = new WalletCore("foundry", "http://127.0.0.1:8545");
  const enabled = await core.enable(fakePage);
  assert.equal(enabled.chainName, "Foundry");
  assert.equal(core.status().enabled, true);
  core.cleanup();
});

test("generate() returns address + 0x privateKey and sets account", async () => {
  const core = new WalletCore("mainnet");
  await core.enable(fakePage);
  const { address, privateKey } = core.generate();
  assert.match(address, /^0x[0-9a-fA-F]{40}$/);
  assert.match(privateKey, /^0x[0-9a-fA-F]{64}$/);
  // generated key derives the same address
  assert.equal(privateKeyToAccount(privateKey as `0x${string}`).address, address);
  // account now reflected in status
  assert.equal(core.status().address, address);
  core.cleanup();
});

test("approve('nope') / reject('nope') -> { success:false }", async () => {
  const core = new WalletCore("mainnet");
  await core.enable(fakePage);

  const approved = await core.approve("nope");
  assert.equal(approved.success, false);
  assert.match(approved.error ?? "", /not found/);

  const rejected = core.reject("nope");
  assert.equal(rejected.success, false);
  assert.match(rejected.error ?? "", /not found/);
  core.cleanup();
});

test("approve/reject before enable -> { success:false, error:'Wallet not enabled' }", async () => {
  const core = new WalletCore("mainnet");
  assert.deepEqual(await core.approve("x"), { success: false, error: "Wallet not enabled" });
  assert.deepEqual(core.reject("x"), { success: false, error: "Wallet not enabled" });
  core.cleanup();
});

test("listPending() shape is an array (empty with no requests)", async () => {
  const core = new WalletCore("mainnet");
  await core.enable(fakePage);
  const pending = core.listPending();
  assert.ok(Array.isArray(pending));
  assert.equal(pending.length, 0);
  core.cleanup();
});

test("formatWalletRequest messages", () => {
  const origin = "https://app.example";

  assert.equal(
    formatWalletRequest("eth_requestAccounts", undefined, origin),
    `${origin} wants to connect to your wallet`,
  );

  assert.equal(
    formatWalletRequest("personal_sign", ["hello world message here"], origin),
    `${origin} wants you to sign message: hello world message here...`,
  );

  const tx = [{ to: "0xabc", value: "1000", data: "0xdeadbeef" }];
  const txMsg = formatWalletRequest("eth_sendTransaction", tx, origin);
  assert.match(txMsg, new RegExp(`^${origin} wants to send transaction:`));
  assert.match(txMsg, /To: 0xabc/);
  assert.match(txMsg, /Value: 1000 wei/);
  assert.match(txMsg, /Data: 0xdeadbeef\.\.\./);

  // default branch
  assert.equal(
    formatWalletRequest("eth_chainId", undefined, origin),
    `${origin} wants to call eth_chainId`,
  );
});
