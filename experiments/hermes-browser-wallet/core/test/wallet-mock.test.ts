import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry } from "viem/chains";
import { chromium, firefox, webkit, type Browser, type Page, type BrowserType } from "playwright";
import { installMockWallet } from "../vendor/wallet-mock/src/installMockWallet.js";
import type { BrowserEngine } from "../src/types.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = join(HERE, "fixtures");

const ANVIL_BIN = `${process.env.HOME}/.foundry/bin/anvil`;
const RPC_URL = "http://127.0.0.1:8545";
const ANVIL_PORT = 8545;

const ANVIL_ACCOUNT = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const ANVIL_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

const BROWSER_NAME = (process.env.TEST_BROWSER as BrowserEngine | undefined) ?? "chromium";

function browserType(name: BrowserEngine): BrowserType {
  if (name === "firefox") return firefox;
  if (name === "webkit") return webkit;
  return chromium;
}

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
        const name = path === "/" ? "/dapp-mock.html" : path;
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
      if (addr && typeof addr === "object")
        resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
      else reject(new Error("could not determine fixture server address"));
    });
  });
}

async function pollOut(
  page: Page,
  ok: (o: Record<string, string>) => boolean,
  timeoutMs = 10000,
): Promise<Record<string, string>> {
  const deadline = Date.now() + timeoutMs;
  let last: Record<string, string> = {};
  do {
    last = await page.evaluate(() => {
      const el = document.getElementById("out");
      return el ? ({ ...(el as HTMLElement).dataset } as Record<string, string>) : {};
    });
    if (ok(last)) return last;
    await new Promise((r) => setTimeout(r, 100));
  } while (Date.now() < deadline);
  return last;
}

let anvil: ChildProcess | undefined;
let server: Server | undefined;
let baseUrl = "";
let browser: Browser | undefined;
let browserMissing = false;

before(async () => {
  // Reuse an already-running anvil (e.g. spawned by a sibling test file) to avoid
  // a port 8545 conflict when files run concurrently.
  if (!(await anvilUp())) {
    anvil = spawn(ANVIL_BIN, ["--silent", "--port", String(ANVIL_PORT)], {
      stdio: ["ignore", "ignore", "inherit"],
    });
    anvil.on("error", (err) => {
      process.stderr.write(`[wallet-mock.test] anvil spawn error: ${err.message}\n`);
    });
  }
  await waitForAnvil();

  const fixture = await startFixtureServer();
  server = fixture.server;
  baseUrl = fixture.baseUrl;

  try {
    browser = await browserType(BROWSER_NAME).launch({ headless: true });
  } catch (err) {
    browserMissing = true;
    process.stderr.write(
      `[wallet-mock.test] browser launch failed (treating as skip): ${String(err)}\n`,
    );
  }
});

after(async () => {
  await browser?.close().catch(() => undefined);
  await new Promise<void>((resolve) => {
    if (!server) return resolve();
    server.close(() => resolve());
  });
  anvil?.kill("SIGTERM");
});

test("mock wallet auto-approves connect, personal_sign, eth_sendTransaction", async (t) => {
  if (browserMissing || !browser) {
    t.skip(`Playwright ${BROWSER_NAME} executable not installed`);
    return;
  }

  const context = await browser.newContext();
  const page = await context.newPage();

  // tsx (esbuild keepNames) wraps named functions with __name(); that helper leaks
  // into the function source Playwright serializes for addInitScript, and is undefined
  // in the page. Shim it before the wallet's init script runs.
  await page.addInitScript(() => {
    const g = globalThis as unknown as { __name?: (fn: unknown) => unknown };
    if (typeof g.__name === "undefined") g.__name = (fn: unknown) => fn;
  });

  const account = privateKeyToAccount(ANVIL_KEY);
  await installMockWallet({
    page,
    account,
    defaultChain: foundry,
    transports: { 31337: http(RPC_URL) },
  });

  await page.goto(`${baseUrl}/dapp-mock.html`, { waitUntil: "domcontentloaded" });
  await pollOut(page, (o) => o.provider === "ready");

  // connect — auto-resolves WITHOUT any approve call.
  await page.click("#connect");
  const connected = await pollOut(
    page,
    (o) => typeof o.account === "string" && o.account.toLowerCase() === ANVIL_ACCOUNT.toLowerCase(),
  );
  assert.equal(connected.account?.toLowerCase(), ANVIL_ACCOUNT.toLowerCase(), "auto-connected");
  assert.equal(connected.connectError, undefined, "no connect error");

  // sign — auto-resolves.
  await page.click("#sign");
  const signed = await pollOut(page, (o) => typeof o.sig === "string");
  assert.match(signed.sig ?? "", /^0x[0-9a-fA-F]+$/, "auto-signed");

  // send — auto-resolves to a tx hash on anvil.
  await page.click("#send");
  const sent = await pollOut(page, (o) => typeof o.hash === "string");
  assert.match(sent.hash ?? "", /^0x[0-9a-fA-F]{64}$/, "auto-sent tx hash");

  await context.close();
});
