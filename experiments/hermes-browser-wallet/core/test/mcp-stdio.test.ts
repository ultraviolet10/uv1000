// End-to-end proof that a real MCP host (e.g. Hermes) can drive this server.
// Spawns src/server.ts over stdio EXACTLY as Hermes would (command + args from
// config.yaml mcp_servers) and performs the genuine MCP handshake: initialize ->
// tools/list -> tools/call. No browser or anvil required (browser_status /
// wallet_status do not launch anything).
import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const here = dirname(fileURLToPath(import.meta.url));
const serverEntry = resolve(here, "../src/server.ts");

async function connect(): Promise<Client> {
  // This is the same launch shape as the Hermes config.yaml mcp_servers block,
  // only using tsx to run raw TS (the monorepo is zero-build, no dist/).
  const transport = new StdioClientTransport({
    command: process.execPath, // node
    args: ["--import=tsx", serverEntry],
    env: { ...process.env, BROWSER_HEADLESS: "true", WALLET_DEFAULT_CHAIN: "sepolia" },
    stderr: "ignore",
  });
  const client = new Client({ name: "hermes-smoke", version: "0.0.0" }, { capabilities: {} });
  await client.connect(transport);
  return client;
}

test("an MCP host can initialize, list tools, and call a tool over stdio", async () => {
  const client = await connect();
  try {
    const { tools } = await client.listTools();
    const names = new Set(tools.map((t) => t.name));

    // Representative tools from both surfaces must be advertised with a schema.
    for (const expected of [
      "browser_navigate",
      "browser_snapshot",
      "browser_status",
      "wallet_enable",
      "wallet_approve",
      "wallet_status",
    ]) {
      assert.ok(names.has(expected), `tools/list is missing ${expected}`);
    }
    assert.ok(tools.length >= 26, `expected >=26 tools, got ${tools.length}`);
    for (const t of tools) {
      assert.equal(typeof t.inputSchema, "object");
      assert.equal((t.inputSchema as { type?: string }).type, "object");
    }

    // tools/call a tool that needs no browser/anvil — proves dispatch + result framing.
    const status = await client.callTool({ name: "browser_status", arguments: {} });
    const content = status.content as Array<{ type: string; text?: string }>;
    assert.ok(content.length > 0 && content[0]!.type === "text");
    assert.match(content[0]!.text ?? "", /Browser:/);
    assert.notEqual(status.isError, true);
  } finally {
    await client.close();
  }
});

test("an MCP host gets a structured isError result for bad arguments", async () => {
  const client = await connect();
  try {
    // Missing required `url` — Ajv rejects before any handler runs.
    const res = await client.callTool({ name: "browser_navigate", arguments: {} });
    assert.equal(res.isError, true);
    const content = res.content as Array<{ type: string; text?: string }>;
    assert.match(content[0]!.text ?? "", /Invalid arguments/);

    // Unknown tool name is reported as an error result, not a transport crash.
    const unknown = await client.callTool({ name: "does_not_exist", arguments: {} });
    assert.equal(unknown.isError, true);
  } finally {
    await client.close();
  }
});
