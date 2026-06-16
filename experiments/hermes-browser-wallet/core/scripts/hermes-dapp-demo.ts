// Watchable, narrated demo of the Hermes wallet-dApp flow. Spawns anvil, serves the
// bundled dApp fixture, launches the BUILT MCP server over stdio with a HEADFUL
// browser, and drives connect -> personal_sign -> eth_sendTransaction entirely
// through MCP tool calls — printing each step so you can watch it happen.
//
//   pnpm run build && pnpm exec tsx scripts/hermes-dapp-demo.ts
//   (or: pnpm --filter '@exp-hermes-browser-wallet/*' run demo)
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = join(HERE, "../test/fixtures");
const SERVER = resolve(HERE, "../dist/server.mjs");

const RPC_URL = "http://127.0.0.1:8545";
const ANVIL_BIN = `${process.env.HOME}/.foundry/bin/anvil`;
const ANVIL_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const BROWSER_NAME = process.env.TEST_BROWSER ?? "chromium";

const step = (msg: string) => console.log(`\n→ ${msg}`);
const ok = (msg: string) => console.log(`  ✓ ${msg}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function anvilUp(): Promise<boolean> {
  try {
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureAnvil(): Promise<ChildProcess | undefined> {
  if (await anvilUp()) {
    ok("reusing running anvil on :8545");
    return undefined;
  }
  step("starting anvil on :8545");
  const anvil = spawn(ANVIL_BIN, ["--silent"], { stdio: ["ignore", "ignore", "inherit"] });
  while (!(await anvilUp())) await sleep(200);
  ok("anvil ready");
  return anvil;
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
      else rej(new Error("no server address"));
    });
  });
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const res = await client.callTool({ name, arguments: args });
  const content = (res.content as Array<{ type: string; text?: string }>) ?? [];
  return {
    text: content.map((c) => c.text ?? "").join("\n"),
    structured: (res.structuredContent as Record<string, unknown>) ?? {},
    isError: res.isError === true,
  };
}

async function readOut(client: Client): Promise<Record<string, string>> {
  const r = await call(client, "browser_evaluate", {
    function:
      "() => { const el = document.getElementById('out'); return el ? { ...el.dataset } : {}; }",
  });
  try {
    return JSON.parse(r.text.replace(/^Evaluation result:\n?/, "")) as Record<string, string>;
  } catch {
    return {};
  }
}

async function poll<T>(fn: () => Promise<T>, done: (v: T) => boolean, ms = 15000): Promise<T> {
  const deadline = Date.now() + ms;
  let last = await fn();
  while (!done(last) && Date.now() < deadline) {
    await sleep(150);
    last = await fn();
  }
  return last;
}

async function pendingId(client: Client, method: string): Promise<string | undefined> {
  const r = await call(client, "wallet_pending");
  const pending = (r.structured.pending as Array<{ id: string; method: string }> | undefined) ?? [];
  return pending.find((p) => p.method === method)?.id;
}

// Click a dApp button, wait for the resulting approval to surface, approve it, and
// wait for the dApp to record the result under `doneKey`.
async function clickApproveAwait(
  client: Client,
  selector: string,
  method: string,
  doneKey: string,
): Promise<Record<string, string>> {
  step(`browser_click {${selector}}  →  ${method}`);
  await call(client, "browser_click", { selector });
  const id = await poll(
    () => pendingId(client, method),
    (v) => !!v,
  );
  step(`wallet_approve {${id}}`);
  await call(client, "wallet_approve", { requestId: id! });
  return poll(
    () => readOut(client),
    (o) => !!o[doneKey],
  );
}

async function main() {
  if (!existsSync(SERVER)) {
    console.error(`Built server missing at ${SERVER}. Run \`pnpm run build\` first.`);
    process.exit(1);
  }

  const anvil = await ensureAnvil();
  const { server, baseUrl } = await startFixtureServer();
  ok(`serving dApp fixture at ${baseUrl}/dapp.html`);

  step(`launching the built MCP server (headful ${BROWSER_NAME}) over stdio`);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [SERVER],
    env: {
      ...process.env,
      BROWSER_ENGINE: BROWSER_NAME,
      BROWSER_HEADLESS: "false",
      WALLET_DEFAULT_CHAIN: "foundry",
    },
    stderr: "inherit",
  });
  const client = new Client({ name: "hermes-dapp-demo", version: "0.0.0" }, { capabilities: {} });
  await client.connect(transport);
  ok("connected");

  try {
    step('wallet_enable {chain:"foundry"}');
    const enabled = await call(client, "wallet_enable", { chain: "foundry" });
    if (enabled.isError) throw new Error(enabled.text);
    ok(`Hermes Wallet enabled on ${enabled.structured.chainName}`);

    step("wallet_import {anvil dev key}");
    const imported = await call(client, "wallet_import", { privateKey: ANVIL_KEY });
    ok(`imported ${imported.structured.address}`);

    step(`browser_navigate {${baseUrl}/dapp.html}`);
    await call(client, "browser_navigate", { url: `${baseUrl}/dapp.html` });
    await poll(
      () => readOut(client),
      (o) => o.provider === "ready",
    );
    ok("dApp discovered Hermes Wallet via EIP-6963");

    const c = await clickApproveAwait(client, "#connect", "eth_requestAccounts", "account");
    ok(`connected: ${c.account}`);
    const s = await clickApproveAwait(client, "#sign", "personal_sign", "sig");
    ok(`signature: ${s.sig?.slice(0, 24)}…`);
    const tx = await clickApproveAwait(client, "#send", "eth_sendTransaction", "hash");
    ok(`mined tx: ${tx.hash}`);

    console.log("\n✅ done — connect, sign, and send all driven through MCP tools against anvil.");
  } finally {
    await client.close().catch(() => {});
    await new Promise<void>((r) => server.close(() => r()));
    anvil?.kill("SIGTERM");
  }
}

main().catch((e) => {
  console.error(`demo failed: ${e instanceof Error ? e.stack : String(e)}`);
  process.exit(1);
});
