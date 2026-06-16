import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { http } from "viem";
import { mainnet, sepolia, polygon, optimism, arbitrum, base, foundry } from "viem/chains";
import type { Page } from "playwright";
import {
  installWalletProvider,
  setRequestHandler,
  approveRequest,
  rejectRequest,
  setSessionAccount,
  getSessionStatus,
  removeSession,
  type WalletProviderConfig,
  type EIP1193RequestMethods,
  type EIP1193RequestParameters,
} from "./wallet-provider.js";

export const SUPPORTED_CHAINS = {
  mainnet,
  sepolia,
  polygon,
  optimism,
  arbitrum,
  base,
  foundry,
} as const;
export type SupportedChainName = keyof typeof SUPPORTED_CHAINS;

type PendingApproval<TMethod extends EIP1193RequestMethods = EIP1193RequestMethods> = {
  [K in TMethod]: {
    id: string;
    method: K;
    origin: string;
    params: EIP1193RequestParameters<K>["params"];
    timestamp: number;
    resolve: (value: unknown) => void;
    reject: (error: Error) => void;
  };
}[TMethod];

export interface PendingSummary {
  id: string;
  method: string;
  origin: string;
}

function log(line: string): void {
  // stderr only — stdout is reserved for the MCP transport.
  process.stderr.write(`[wallet] ${line}\n`);
}

export function formatWalletRequest(
  method: string,
  params: unknown[] | undefined,
  origin: string,
): string {
  switch (method) {
    case "eth_requestAccounts":
      return `${origin} wants to connect to your wallet`;
    case "eth_sendTransaction": {
      const tx = params?.[0] as any;
      return `${origin} wants to send transaction:\n  To: ${tx?.to}\n  Value: ${tx?.value} wei\n  Data: ${tx?.data?.slice(0, 50)}...`;
    }
    case "personal_sign": {
      const message = params?.[0] as string;
      return `${origin} wants you to sign message: ${message?.slice(0, 50)}...`;
    }
    case "eth_signTypedData_v4":
      return `${origin} wants you to sign typed data`;
    default:
      return `${origin} wants to call ${method}`;
  }
}

/**
 * Owns wallet session state and the approval queue. Instantiate ONCE per process
 * (it registers the module-global request handler in wallet-provider.ts).
 */
export class WalletCore {
  sessionId: string | undefined;
  private pendingApprovals = new Map<string, PendingApproval>();

  constructor(
    private readonly defaultChain: string,
    private readonly defaultRpcUrl?: string,
  ) {
    setRequestHandler(async (request) => {
      return new Promise((resolve, reject) => {
        const approval: PendingApproval = { ...request, resolve, reject };
        this.pendingApprovals.set(request.id, approval);
        log(
          `approval required: ${formatWalletRequest(request.method, request.params as unknown[] | undefined, request.origin)}`,
        );
        log(`approve with requestId="${request.id}" or reject with requestId="${request.id}"`);
      });
    });
  }

  private resolveChain(name?: string) {
    const chainName = (name ?? this.defaultChain) as SupportedChainName;
    return SUPPORTED_CHAINS[chainName] ?? mainnet;
  }

  async enable(page: Page, chainName?: string): Promise<{ sessionId: string; chainName: string }> {
    const chain = this.resolveChain(chainName);
    // WALLET_RPC_URL overrides the chain's default RPC; falls back to viem's
    // public default for the chain (foundry defaults to http://127.0.0.1:8545).
    const transport = this.defaultRpcUrl ? http(this.defaultRpcUrl) : http();
    const config: WalletProviderConfig = {
      defaultChain: chain,
      transports: { [chain.id]: transport },
    };
    this.sessionId = await installWalletProvider(page, config);
    return { sessionId: this.sessionId, chainName: chain.name };
  }

  importKey(privateKey: string): { address: string } {
    if (!this.sessionId) throw new Error("Wallet not enabled. Call wallet_enable first.");
    const account = privateKeyToAccount(privateKey as `0x${string}`);
    setSessionAccount(this.sessionId, account);
    return { address: account.address };
  }

  generate(): { address: string; privateKey: string } {
    if (!this.sessionId) throw new Error("Wallet not enabled. Call wallet_enable first.");
    const privateKey = generatePrivateKey();
    const account = privateKeyToAccount(privateKey);
    setSessionAccount(this.sessionId, account);
    return { address: account.address, privateKey };
  }

  status(): {
    enabled: boolean;
    connected?: boolean;
    address?: string;
    chainId?: number;
    pendingCount?: number;
    pending: PendingSummary[];
  } {
    if (!this.sessionId) return { enabled: false, pending: [] };
    const status = getSessionStatus(this.sessionId);
    const pending = this.listPending();
    if (!status) return { enabled: true, pending };
    return {
      enabled: true,
      connected: status.connected,
      address: status.address,
      chainId: status.chainId,
      pendingCount: status.pendingCount,
      pending,
    };
  }

  listPending(): PendingSummary[] {
    return Array.from(this.pendingApprovals.values()).map((r) => ({
      id: r.id,
      method: r.method,
      origin: r.origin,
    }));
  }

  async approve(
    requestId: string,
  ): Promise<{ success: boolean; result?: unknown; error?: string; method?: string }> {
    if (!this.sessionId) return { success: false, error: "Wallet not enabled" };
    const approval = this.pendingApprovals.get(requestId);
    if (!approval)
      return { success: false, error: `Request ${requestId} not found or already handled` };
    const result = await approveRequest(this.sessionId, requestId);
    this.pendingApprovals.delete(requestId);
    if (result.success) {
      approval.resolve(result.result);
      return { success: true, result: result.result, method: approval.method };
    }
    approval.reject(new Error(result.error));
    return { success: false, error: result.error, method: approval.method };
  }

  reject(requestId: string, reason?: string): { success: boolean; error?: string } {
    if (!this.sessionId) return { success: false, error: "Wallet not enabled" };
    const approval = this.pendingApprovals.get(requestId);
    if (!approval)
      return { success: false, error: `Request ${requestId} not found or already handled` };
    const result = rejectRequest(this.sessionId, requestId, reason ?? "User rejected request");
    if (result.success) {
      this.pendingApprovals.delete(requestId);
      approval.reject(new Error(reason ?? "User rejected request"));
      return { success: true };
    }
    return { success: false, error: result.error };
  }

  cleanup(): void {
    if (this.sessionId) removeSession(this.sessionId);
    this.sessionId = undefined;
    this.pendingApprovals.clear();
  }
}
