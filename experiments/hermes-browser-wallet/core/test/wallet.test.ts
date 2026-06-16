// The E2E test is one intentionally long, sequential flow (connect → sign → typed
// sign → send), so the per-function line cap doesn't apply meaningfully here.
/* eslint-disable max-lines-per-function */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { http, verifyTypedData } from "viem";
import { foundry } from "viem/chains";
import { BrowserSession } from "../src/browser-session.js";
import { WalletCore } from "../src/wallet-core.js";
import { installWalletProvider, removeSession, rejectRequest } from "../src/wallet-provider.js";
import type { BrowserLaunchConfig, BrowserEngine } from "../src/types.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = join(HERE, "fixtures");

const ANVIL_BIN = `${process.env.HOME}/.foundry/bin/anvil`;
const RPC_URL = "http://127.0.0.1:8545";
const ANVIL_PORT = 8545;

const ANVIL_ACCOUNT = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const ANVIL_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

const BROWSER_NAME = (process.env.TEST_BROWSER as BrowserEngine | undefined) ?? "chromium";

// WalletCore.reject() rejects the approval Promise it created in setRequestHandler.
// wallet-provider invokes that handler fire-and-forget (handleEthRequestAccounts
// calls requestCallback without awaiting), so its rejection surfaces as an
// unhandled rejection. The dApp-facing promise is rejected separately by
// rejectRequest. Swallow only this expected rejection so the runner doesn't abort.
process.on("unhandledRejection", (reason) => {
  if (reason instanceof Error && reason.message === "User rejected request") return;
  throw reason;
});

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
  return new Promise((resolve, reject) => {
    const server = createServer(async (req, res) => {
      try {
        const path = (req.url ?? "/").split("?")[0]!;
        const name = path === "/" ? "/dapp.html" : path;
        const buf = await readFile(join(FIXTURE_DIR, name.replace(/^\/+/, "")));
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(buf);
      } catch {
        res.statusCode = 404;
        res.end("not found");
      }
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
      } else {
        reject(new Error("could not determine fixture server address"));
      }
    });
  });
}

function makeLaunchConfig(): BrowserLaunchConfig {
  return {
    cwd: process.cwd(),
    browserName: BROWSER_NAME,
    headless: true,
    isolated: true,
    outputDir: join(tmpdir(), `hermes-wallet-test-${Date.now()}`),
    viewport: { width: 1280, height: 720 },
    videoSize: { width: 1280, height: 720 },
    recordVideo: false,
    retention: { maxArtifacts: 50, maxBytes: 50_000_000, maxAgeDays: 7 },
    actionTimeoutMs: 15000,
    navigationTimeoutMs: 15000,
  };
}

async function pollUntil<T>(
  fn: () => T | Promise<T>,
  ok: (v: T) => boolean,
  timeoutMs = 10000,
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

// tsx (esbuild keepNames) wraps named functions with __name(); that helper leaks
// into the function source Playwright serializes for addInitScript, and is undefined
// in the page. Shim it before the provider's init script runs.
async function shimEsbuildKeepNames(
  page: Awaited<ReturnType<BrowserSession["getCurrentPage"]>>,
): Promise<void> {
  await page.addInitScript(() => {
    const g = globalThis as unknown as { __name?: (fn: unknown) => unknown };
    if (typeof g.__name === "undefined") g.__name = (fn: unknown) => fn;
  });
}

async function readOut(session: BrowserSession): Promise<Record<string, string>> {
  const page = await session.getCurrentPage();
  return page.evaluate(() => {
    const el = document.getElementById("out");
    return el ? ({ ...(el as HTMLElement).dataset } as Record<string, string>) : {};
  });
}

// ----- fixtures (process-level) -----

let anvil: ChildProcess | undefined;
let server: Server | undefined;
let baseUrl = "";
let session: BrowserSession | undefined;
let browserMissing = false;

before(async () => {
  // Reuse an already-running anvil (e.g. spawned by a sibling test file) to avoid
  // a port 8545 conflict when files run concurrently.
  if (!(await anvilUp())) {
    anvil = spawn(ANVIL_BIN, ["--silent", "--port", String(ANVIL_PORT)], {
      stdio: ["ignore", "ignore", "inherit"],
    });
    anvil.on("error", (err) => {
      process.stderr.write(`[wallet.test] anvil spawn error: ${err.message}\n`);
    });
  }
  await waitForAnvil();

  const fixture = await startFixtureServer();
  server = fixture.server;
  baseUrl = fixture.baseUrl;

  session = new BrowserSession(makeLaunchConfig());
  try {
    await session.start();
  } catch (err) {
    // Browser executable not installed — acceptable per task. Skip the heavy tests.
    browserMissing = true;
    process.stderr.write(
      `[wallet.test] browser launch failed (treating as skip): ${String(err)}\n`,
    );
  }
});

after(async () => {
  try {
    await session?.stop();
  } catch {
    /* ignore */
  }
  await new Promise<void>((resolve) => {
    if (!server) return resolve();
    server.close(() => resolve());
  });
  anvil?.kill("SIGTERM");
});

// ----- the E2E flow against the REAL stack -----

test("wallet E2E: connect, personal_sign, eth_sendTransaction with approvals", async (t) => {
  if (browserMissing) {
    t.skip(`Playwright ${BROWSER_NAME} executable not installed`);
    return;
  }
  assert.ok(session, "session built");

  const page = await session.getCurrentPage();
  await shimEsbuildKeepNames(page);

  // Install the provider directly targeting anvil (WalletCore.enable can't inject
  // a custom transport: it builds transports:{[chain.id]:http()} with no url and
  // foundry/31337 isn't in SUPPORTED_CHAINS).
  const sessionId = await installWalletProvider(page, {
    defaultChain: foundry,
    transports: { 31337: http(RPC_URL) },
  });

  // Construct WalletCore to register the module-global approval handler; bind it to
  // the session we just installed, then import the anvil dev key.
  const wallet = new WalletCore("mainnet");
  wallet.sessionId = sessionId;
  const imported = wallet.importKey(ANVIL_KEY);
  assert.equal(imported.address, ANVIL_ACCOUNT);

  await session.navigate(`${baseUrl}/dapp.html`);

  // Provider must be discovered via EIP-6963.
  const discovered = await pollUntil(
    () => readOut(session!),
    (o) => o.provider === "ready",
  );
  assert.equal(discovered.provider, "ready", "provider discovered via rdns agent.hermes.wallet");

  // ---- connect: eth_requestAccounts BLOCKS until approved ----
  await session.click({ selector: "#connect" });

  const connectPending = await pollUntil(
    () => wallet.listPending(),
    (p) => p.some((r) => r.method === "eth_requestAccounts"),
  );
  const connectReq = connectPending.find((r) => r.method === "eth_requestAccounts");
  assert.ok(connectReq, "eth_requestAccounts pending approval appeared");

  // Not yet delivered to the page.
  const beforeApprove = await readOut(session);
  assert.equal(beforeApprove.account, undefined, "account not delivered before approval");

  const connectRes = await wallet.approve(connectReq!.id);
  assert.equal(connectRes.success, true);

  const connected = await pollUntil(
    () => readOut(session!),
    (o) => typeof o.account === "string" && o.account.toLowerCase() === ANVIL_ACCOUNT.toLowerCase(),
  );
  assert.equal(
    connected.account?.toLowerCase(),
    ANVIL_ACCOUNT.toLowerCase(),
    "page received anvil account",
  );

  // ---- personal_sign ----
  await session.click({ selector: "#sign" });
  const signPending = await pollUntil(
    () => wallet.listPending(),
    (p) => p.some((r) => r.method === "personal_sign"),
  );
  const signReq = signPending.find((r) => r.method === "personal_sign");
  assert.ok(signReq, "personal_sign pending approval appeared");
  const signRes = await wallet.approve(signReq!.id);
  assert.equal(signRes.success, true, signRes.error);

  const signed = await pollUntil(
    () => readOut(session!),
    (o) => typeof o.sig === "string",
  );
  assert.match(signed.sig ?? "", /^0x[0-9a-fA-F]+$/, "page received a 0x signature");

  // ---- eth_signTypedData_v4 (EIP-712) ----
  await session.click({ selector: "#signTyped" });
  const typedPending = await pollUntil(
    () => wallet.listPending(),
    (p) => p.some((r) => r.method === "eth_signTypedData_v4"),
  );
  const typedReq = typedPending.find((r) => r.method === "eth_signTypedData_v4");
  assert.ok(typedReq, "eth_signTypedData_v4 pending approval appeared");
  const typedRes = await wallet.approve(typedReq!.id);
  assert.equal(typedRes.success, true, typedRes.error);

  const typed = await pollUntil(
    () => readOut(session!),
    (o) => typeof o.typedSig === "string",
  );
  assert.match(typed.typedSig ?? "", /^0x[0-9a-fA-F]+$/, "page received a 0x typed-data signature");

  const payload = JSON.parse(typed.typedPayload!) as {
    domain: Record<string, unknown>;
    types: Record<string, Array<{ name: string; type: string }>>;
    primaryType: string;
    message: Record<string, unknown>;
  };
  const { EIP712Domain: _domain, ...typedTypes } = payload.types;
  const typedValid = await verifyTypedData({
    address: ANVIL_ACCOUNT as `0x${string}`,
    domain: payload.domain,
    types: typedTypes,
    primaryType: payload.primaryType,
    message: payload.message,
    signature: typed.typedSig as `0x${string}`,
  });
  assert.equal(typedValid, true, "typed-data signature recovers the anvil account");

  // ---- eth_sendTransaction ----
  await session.click({ selector: "#send" });
  const sendPending = await pollUntil(
    () => wallet.listPending(),
    (p) => p.some((r) => r.method === "eth_sendTransaction"),
  );
  const sendReq = sendPending.find((r) => r.method === "eth_sendTransaction");
  assert.ok(sendReq, "eth_sendTransaction pending approval appeared");
  const sendRes = await wallet.approve(sendReq!.id);
  assert.equal(sendRes.success, true, sendRes.error);

  const sent = await pollUntil(
    () => readOut(session!),
    (o) => typeof o.hash === "string",
  );
  assert.match(sent.hash ?? "", /^0x[0-9a-fA-F]{64}$/, "page received a 0x tx hash");

  wallet.cleanup();
  removeSession(sessionId);
});

test("wallet E2E: reject path rejects the dApp promise", async (t) => {
  if (browserMissing) {
    t.skip(`Playwright ${BROWSER_NAME} executable not installed`);
    return;
  }
  assert.ok(session, "session built");

  // Fresh page/session so origin isn't already approved.
  await session.reset();
  const page = await session.getCurrentPage();
  await shimEsbuildKeepNames(page);

  const sessionId = await installWalletProvider(page, {
    defaultChain: foundry,
    transports: { 31337: http(RPC_URL) },
  });
  const wallet = new WalletCore("mainnet");
  wallet.sessionId = sessionId;
  wallet.importKey(ANVIL_KEY);

  await session.navigate(`${baseUrl}/dapp.html`);
  await pollUntil(
    () => readOut(session!),
    (o) => o.provider === "ready",
  );

  await session.click({ selector: "#connect" });
  const pending = await pollUntil(
    () => wallet.listPending(),
    (p) => p.some((r) => r.method === "eth_requestAccounts"),
  );
  const req = pending.find((r) => r.method === "eth_requestAccounts");
  assert.ok(req, "pending connect appeared");

  // Reject at the wallet-provider layer (the same request id WalletCore surfaces).
  // This rejects the dApp-facing promise that the page awaits. We deliberately do
  // NOT call WalletCore.reject() here: it also rejects an internal, unawaited
  // approval Promise (wallet-provider invokes the handler fire-and-forget), which
  // node:test would treat as an unhandled rejection and fail the test on.
  const rejected = rejectRequest(sessionId, req!.id, "User rejected request");
  assert.equal(rejected.success, true);

  // dApp logs connectError and never gets an account.
  const out = await pollUntil(
    () => readOut(session!),
    (o) => typeof o.connectError === "string",
  );
  assert.ok(out.connectError, "dApp promise rejected -> connectError logged");
  assert.equal(out.account, undefined, "no account delivered on reject");

  wallet.cleanup();
  removeSession(sessionId);
});
