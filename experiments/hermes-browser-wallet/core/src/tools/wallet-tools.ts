import { Type } from "@sinclair/typebox";
import type { ToolDef } from "./registry.js";

export const walletTools: ToolDef[] = [
  {
    name: "wallet_enable",
    description:
      "Enable the wallet provider in the current browser page. After enabling, it appears in dApp 'Connect Wallet' dialogs as 'Hermes Wallet'.",
    inputSchema: Type.Object({
      chain: Type.Optional(
        Type.String({
          description:
            "Chain (mainnet, sepolia, polygon, optimism, arbitrum, base, foundry). The RPC endpoint comes from the WALLET_RPC_URL env var; otherwise the chain's public default is used (foundry defaults to http://127.0.0.1:8545 for local anvil).",
        }),
      ),
    }),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const page = await session.getCurrentPage();
      const { sessionId, chainName } = await deps.wallet.enable(page, args.chain);
      return {
        text: `Wallet enabled (session ${sessionId.slice(0, 8)}...) on ${chainName}. Navigate to a dApp and connect.`,
        structured: { sessionId, chainName },
      };
    },
  },
  {
    name: "wallet_import",
    description: "Import a private key (held in memory for this session only).",
    inputSchema: Type.Object({
      privateKey: Type.String({ description: "Ethereum private key (0x...)" }),
    }),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: async (args, deps) => {
      const { address } = deps.wallet.importKey(args.privateKey);
      return {
        text: `Wallet imported: ${address}. Key held in memory for this session only.`,
        structured: { address },
      };
    },
  },
  {
    name: "wallet_generate",
    description: "Generate a new random test wallet (testnet use only).",
    inputSchema: Type.Object({}),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    handler: async (_args, deps) => {
      const { address, privateKey } = deps.wallet.generate();
      return {
        text: `Generated test wallet: ${address}\nPrivate key: ${privateKey}\nFund with testnet ETH only.`,
        structured: { address },
      };
    },
  },
  {
    name: "wallet_status",
    description: "Get wallet status: address, chain, and pending approvals.",
    inputSchema: Type.Object({}),
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: async (_args, deps) => {
      const s = deps.wallet.status();
      return { text: JSON.stringify(s, null, 2), structured: s };
    },
  },
  {
    name: "wallet_pending",
    description: "List pending wallet approval requests.",
    inputSchema: Type.Object({}),
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: async (_args, deps) => {
      const pending = deps.wallet.listPending();
      return {
        text: pending.length
          ? pending.map((p) => `${p.id} — ${p.method} from ${p.origin}`).join("\n")
          : "No pending requests.",
        structured: { pending },
      };
    },
  },
  {
    name: "wallet_approve",
    description: "Approve a pending wallet request (connection, transaction, or signing).",
    inputSchema: Type.Object({
      requestId: Type.String({ description: "The request ID to approve." }),
    }),
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    handler: async (args, deps) => {
      const r = await deps.wallet.approve(args.requestId);
      if (!r.success) return { text: `Failed: ${r.error}`, isError: true };
      let msg = `Approved ${args.requestId}`;
      if (r.method === "eth_sendTransaction") msg += `\nTransaction hash: ${r.result}`;
      else if (r.method === "personal_sign") msg += `\nSignature: ${r.result}`;
      else if (r.method === "eth_requestAccounts")
        msg += `\nConnected: ${(r.result as string[]).join(", ")}`;
      return { text: msg, structured: { result: r.result } };
    },
  },
  {
    name: "wallet_reject",
    description: "Reject a pending wallet request.",
    inputSchema: Type.Object({
      requestId: Type.String({ description: "The request ID to reject." }),
      reason: Type.Optional(Type.String()),
    }),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: async (args, deps) => {
      const r = deps.wallet.reject(args.requestId, args.reason);
      return r.success
        ? { text: `Rejected ${args.requestId}` }
        : { text: `Failed: ${r.error}`, isError: true };
    },
  },
];
