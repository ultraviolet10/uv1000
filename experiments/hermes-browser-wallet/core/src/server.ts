#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { BrowserSession } from "./browser-session.js";
import { WalletCore } from "./wallet-core.js";
import { buildRegistry, type ToolDeps } from "./tools/registry.js";
import { getConfig } from "./config.js";

async function main() {
  const config = getConfig();
  const registry = buildRegistry();
  const wallet = new WalletCore(config.walletDefaultChain, config.walletRpcUrl);

  let session: BrowserSession | undefined;
  const getSession = async (): Promise<BrowserSession> => {
    if (!session) {
      session = new BrowserSession(config.browser);
      await session.start();
    }
    return session;
  };
  const resetSession = async (_reason?: string): Promise<void> => {
    if (session) {
      await session.stop();
      session = undefined;
    }
    wallet.cleanup();
  };
  const deps: ToolDeps = {
    getSession,
    resetSession,
    cleanSession: async () => (await getSession()).cleanupArtifacts().then((r) => r.text),
    statusText: () => {
      const s = session?.getStatus();
      if (!s || !s.started) return "Browser: idle";
      return `Browser: ${s.browserName}${s.headless ? " headless" : ""} | ${s.tabCount} tab(s)${s.currentUrl ? " | " + s.currentUrl : ""}`;
    },
    wallet,
  };

  const server = new Server(
    { name: "hermes-browser-wallet", version: "0.1.0" },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: registry.list() }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const { name, arguments: args } = req.params;
    const result = await registry.call(name, args, deps);
    const out: {
      content: Array<
        | { type: "text"; text: string }
        | { type: "image"; data: string; mimeType: "image/png" | "image/jpeg" }
      >;
      structuredContent?: Record<string, unknown>;
      isError?: boolean;
    } = {
      content: [{ type: "text", text: result.text }],
    };
    for (const img of result.images ?? []) {
      out.content.push({ type: "image", data: img.data, mimeType: img.mimeType });
    }
    if (result.structured && Object.keys(result.structured).length > 0)
      out.structuredContent = result.structured;
    if (result.isError) out.isError = true;
    return out;
  });

  const shutdown = async () => {
    try {
      await resetSession("shutdown");
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  const transport = new StdioServerTransport();
  transport.onclose = () => {
    void resetSession("transport closed");
  };
  await server.connect(transport);
  process.stderr.write("[hermes-browser-wallet] MCP server ready on stdio\n");
}

main().catch((e) => {
  process.stderr.write(`fatal: ${e instanceof Error ? e.stack : String(e)}\n`);
  process.exit(1);
});
