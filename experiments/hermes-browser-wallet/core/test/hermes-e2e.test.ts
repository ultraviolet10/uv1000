// End-to-end proof of the Hermes path: drives a wallet dApp through ONLY MCP tool
// calls over real stdio against the BUILT server (dist/server.mjs) — exactly what a
// Hermes agent does. No test-side bypass: the wallet reaches anvil through
// `wallet_enable{chain:"foundry"}` (foundry's default RPC is 127.0.0.1:8545).
//
// Requires the built server (run `pnpm build` first; the `test:e2e` script does this).
// The E2E test is one intentionally long, sequential flow (connect → sign → typed
// sign → send), so the per-function line cap doesn't apply meaningfully here.
/* eslint-disable max-lines-per-function */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { verifyTypedData } from "viem";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = join(HERE, "fixtures");
const SERVER = resolve(HERE, "../dist/server.mjs");

const ANVIL_BIN = `${process.env.HOME}/.foundry/bin/anvil`;
const RPC_URL = "http://127.0.0.1:8545";
const ANVIL_PORT = 8545;
const ANVIL_ACCOUNT = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const ANVIL_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const BROWSER_NAME = process.env.TEST_BROWSER ?? "chromium";

// ----- helpers -----

async function anvilUp(): Promise<boolean> {
  try {
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { result?: string };
    return typeof json.result === "string";
  } catch {
    return false;
  }
}

async function waitForAnvil(timeoutMs = 20000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await anvilUp()) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`anvil did not accept connections within ${timeoutMs}ms`);
}

function startFixtureServer(): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((res, rej) => {
    const server = createServer(async (req, response) => {
      try {
        const path = (req.url ?? "/").split("?")[0]!;
        const name = path === "/" ? "/dapp.html" : path;
        const buf = await readFile(join(FIXTURE_DIR, name.replace(/^\/+/, "")));
        response.setHeader("content-type", "text/html; charset=utf-8");
        response.end(buf);
      } catch {
        response.statusCode = 404;
        response.end("not found");
      }
    });
    server.on("error", rej);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object")
        res({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
      else rej(new Error("could not determine fixture server address"));
    });
  });
}

async function pollUntil<T>(
  fn: () => T | Promise<T>,
  ok: (v: T) => boolean,
  timeoutMs = 12000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T;
  do {
    last = await fn();
    if (ok(last)) return last;
    await new Promise((r) => setTimeout(r, 100));
  } while (Date.now() < deadline);
  return last;
}

interface ToolResult {
  text: string;
  structured: Record<string, unknown>;
  isError: boolean;
}

async function callTool(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<ToolResult> {
  const res = await client.callTool({ name, arguments: args });
  const content = (res.content as Array<{ type: string; text?: string }>) ?? [];
  const text = content.map((c) => c.text ?? "").join("\n");
  return {
    text,
    structured: (res.structuredContent as Record<string, unknown>) ?? {},
    isError: res.isError === true,
  };
}

// browser_evaluate returns "Evaluation result:\n<json>" — read the dApp's #out dataset.
async function readOut(client: Client): Promise<Record<string, string>> {
  const r = await callTool(client, "browser_evaluate", {
    function:
      "() => { const el = document.getElementById('out'); return el ? { ...el.dataset } : {}; }",
  });
  const json = r.text.replace(/^Evaluation result:\n?/, "");
  try {
    return JSON.parse(json) as Record<string, string>;
  } catch {
    return {};
  }
}

interface PendingItem {
  id: string;
  method: string;
  origin: string;
}

async function pendingOf(client: Client, method: string): Promise<PendingItem | undefined> {
  const r = await callTool(client, "wallet_pending");
  const pending = (r.structured.pending as PendingItem[] | undefined) ?? [];
  return pending.find((p) => p.method === method);
}

// ----- process-level fixtures -----

let anvil: ChildProcess | undefined;
let server: Server | undefined;
let baseUrl = "";
let client: Client | undefined;
let browserMissing = false;

before(async () => {
  assert.ok(
    existsSync(SERVER),
    `built server missing at ${SERVER} — run \`pnpm build\` first (the test:e2e script does this)`,
  );

  if (!(await anvilUp())) {
    anvil = spawn(ANVIL_BIN, ["--silent", "--port", String(ANVIL_PORT)], {
      stdio: ["ignore", "ignore", "inherit"],
    });
    anvil.on("error", (err) =>
      process.stderr.write(`[hermes-e2e] anvil spawn error: ${err.message}\n`),
    );
  }
  await waitForAnvil();

  const fixture = await startFixtureServer();
  server = fixture.server;
  baseUrl = fixture.baseUrl;

  // Launch the BUILT server over stdio exactly as Hermes would.
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [SERVER],
    env: {
      ...process.env,
      BROWSER_ENGINE: BROWSER_NAME,
      BROWSER_HEADLESS: "true",
      WALLET_DEFAULT_CHAIN: "foundry",
    },
    stderr: "ignore",
  });
  client = new Client({ name: "hermes-e2e", version: "0.0.0" }, { capabilities: {} });
  await client.connect(transport);
});

after(async () => {
  try {
    await client?.close();
  } catch {
    /* ignore */
  }
  await new Promise<void>((res) => {
    if (!server) return res();
    server.close(() => res());
  });
  anvil?.kill("SIGTERM");
});

test("Hermes drives connect / personal_sign / eth_sendTransaction through MCP stdio against anvil", async (t) => {
  assert.ok(client, "client connected");

  // wallet_enable triggers the first browser launch. If the engine isn't installed,
  // skip (acceptable in environments without browsers).
  const enabled = await callTool(client, "wallet_enable", { chain: "foundry" });
  if (enabled.isError && /executable|launch|install|Failed to|ENOENT/i.test(enabled.text)) {
    browserMissing = true;
    t.skip(`Playwright ${BROWSER_NAME} executable not installed: ${enabled.text}`);
    return;
  }
  assert.equal(enabled.isError, false, enabled.text);
  assert.equal(enabled.structured.chainName, "Foundry", "enabled on the foundry chain");

  const imported = await callTool(client, "wallet_import", { privateKey: ANVIL_KEY });
  assert.equal(imported.isError, false, imported.text);
  assert.equal((imported.structured.address as string)?.toLowerCase(), ANVIL_ACCOUNT.toLowerCase());

  const nav = await callTool(client, "browser_navigate", { url: `${baseUrl}/dapp.html` });
  assert.equal(nav.isError, false, nav.text);

  // EIP-6963 discovery: "Hermes Wallet" announced into the page.
  const discovered = await pollUntil(
    () => readOut(client!),
    (o) => o.provider === "ready",
  );
  assert.equal(
    discovered.provider,
    "ready",
    "Hermes Wallet discovered via EIP-6963 (agent.hermes.wallet)",
  );

  // ---- connect ----
  await callTool(client, "browser_click", { selector: "#connect" });
  const connectReq = await pollUntil(
    () => pendingOf(client!, "eth_requestAccounts"),
    (r) => !!r,
  );
  assert.ok(connectReq, "eth_requestAccounts pending approval surfaced via wallet_pending");
  const connectApproved = await callTool(client, "wallet_approve", { requestId: connectReq!.id });
  assert.equal(connectApproved.isError, false, connectApproved.text);
  const connected = await pollUntil(
    () => readOut(client!),
    (o) => o.account?.toLowerCase() === ANVIL_ACCOUNT.toLowerCase(),
  );
  assert.equal(
    connected.account?.toLowerCase(),
    ANVIL_ACCOUNT.toLowerCase(),
    "dApp received the account",
  );

  // ---- personal_sign ----
  await callTool(client, "browser_click", { selector: "#sign" });
  const signReq = await pollUntil(
    () => pendingOf(client!, "personal_sign"),
    (r) => !!r,
  );
  assert.ok(signReq, "personal_sign pending surfaced");
  const signApproved = await callTool(client, "wallet_approve", { requestId: signReq!.id });
  assert.equal(signApproved.isError, false, signApproved.text);
  const signed = await pollUntil(
    () => readOut(client!),
    (o) => typeof o.sig === "string",
  );
  assert.match(signed.sig ?? "", /^0x[0-9a-fA-F]+$/, "dApp received a 0x signature");

  // ---- eth_signTypedData_v4 (EIP-712: SIWE, Permit2, Seaport, ...) ----
  await callTool(client, "browser_click", { selector: "#signTyped" });
  const typedReq = await pollUntil(
    () => pendingOf(client!, "eth_signTypedData_v4"),
    (r) => !!r,
  );
  assert.ok(typedReq, "eth_signTypedData_v4 pending surfaced");
  const typedApproved = await callTool(client, "wallet_approve", { requestId: typedReq!.id });
  assert.equal(typedApproved.isError, false, typedApproved.text);
  const typed = await pollUntil(
    () => readOut(client!),
    (o) => typeof o.typedSig === "string",
  );
  assert.match(typed.typedSig ?? "", /^0x[0-9a-fA-F]+$/, "dApp received a 0x typed-data signature");

  // Verify the signature against the EXACT payload the page signed, recovering the anvil account.
  const payload = JSON.parse(typed.typedPayload!) as {
    domain: Record<string, unknown>;
    types: Record<string, Array<{ name: string; type: string }>>;
    primaryType: string;
    message: Record<string, unknown>;
  };
  const { EIP712Domain: _domain, ...types } = payload.types;
  const valid = await verifyTypedData({
    address: ANVIL_ACCOUNT as `0x${string}`,
    domain: payload.domain,
    types,
    primaryType: payload.primaryType,
    message: payload.message,
    signature: typed.typedSig as `0x${string}`,
  });
  assert.equal(valid, true, "typed-data signature recovers the anvil account");

  // ---- eth_sendTransaction ----
  await callTool(client, "browser_click", { selector: "#send" });
  const sendReq = await pollUntil(
    () => pendingOf(client!, "eth_sendTransaction"),
    (r) => !!r,
  );
  assert.ok(sendReq, "eth_sendTransaction pending surfaced");
  const sendApproved = await callTool(client, "wallet_approve", { requestId: sendReq!.id });
  assert.equal(sendApproved.isError, false, sendApproved.text);
  const sent = await pollUntil(
    () => readOut(client!),
    (o) => typeof o.hash === "string",
  );
  assert.match(sent.hash ?? "", /^0x[0-9a-fA-F]{64}$/, "dApp received a mined 0x tx hash");
});

test("wallet_status reflects the connected session", async (t) => {
  assert.ok(client, "client connected");
  if (browserMissing) {
    t.skip("browser not installed");
    return;
  }
  const status = await callTool(client, "wallet_status");
  assert.equal(status.isError, false, status.text);
  assert.equal(status.structured.enabled, true);
  assert.equal((status.structured.address as string)?.toLowerCase(), ANVIL_ACCOUNT.toLowerCase());
});
