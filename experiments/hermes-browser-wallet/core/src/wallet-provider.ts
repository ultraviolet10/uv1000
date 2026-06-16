import type { Page, BrowserContext } from "playwright";
import {
  type LocalAccount,
  type Chain,
  type Transport,
  type EIP1193Parameters,
  type PublicRpcSchema,
  type WalletRpcSchema,
  type EIP1193Provider,
} from "viem";
import { createWalletClient, http } from "viem";
import * as chains from "viem/chains";
import { randomUUID } from "crypto";

export type RPCMethods = [...PublicRpcSchema, ...WalletRpcSchema];
export type EIP1193RequestMethods = RPCMethods[number]["Method"];

export type EIP1193RequestParameters<
  TMethod extends EIP1193RequestMethods = EIP1193RequestMethods,
> = Extract<EIP1193Parameters<RPCMethods>, { method: TMethod }>;

export type EIP1193RequestResult<TMethod extends EIP1193RequestMethods = EIP1193RequestMethods> =
  Extract<RPCMethods[number], { Method: TMethod }>["ReturnType"];

// Wallet state storage - scoped to pi session
interface WalletSession {
  id: string;
  account: LocalAccount | undefined;
  chain: Chain;
  transports: Record<number, Transport>;
  connected: boolean; // Whether user has approved connection for this dApp
  approvedOrigins: Set<string>; // Origins that can auto-connect
  pendingRequests: Map<string, PendingRequest>;
}

export type PendingRequest<TMethod extends EIP1193RequestMethods = EIP1193RequestMethods> = {
  [K in TMethod]: {
    id: string;
    method: K;
    params: EIP1193RequestParameters<K>["params"];
    origin: string;
    // Widened to `unknown` so per-method PendingRequest values can be stored in a
    // uniform Map without contravariance fights. The runtime invariant that the
    // forwarded value matches the method's result shape is enforced by
    // approveRequest's per-method dispatch.
    resolve: (value: unknown) => void;
    reject: (error: Error) => void;
    timestamp: number;
  };
}[TMethod];

// Global wallet sessions across all pages
const walletSessions = new Map<string, WalletSession>();

// Request callback - set by the extension to handle UI/approval
let requestCallback: ((request: PendingRequest) => Promise<unknown>) | undefined;

export interface WalletProviderConfig {
  account?: LocalAccount; // If not set, pi will prompt to create/import
  defaultChain?: Chain;
  transports?: Record<number, Transport>;
  autoApproveOrigins?: string[]; // For trusted dApps during testing
}

export async function installWalletProvider(
  pageOrContext: Page | BrowserContext,
  config: WalletProviderConfig = {},
): Promise<string> {
  const uuid = randomUUID();
  const session: WalletSession = {
    id: uuid,
    account: config.account,
    chain: config.defaultChain ?? getChain(),
    transports: config.transports ?? {},
    connected: false,
    approvedOrigins: new Set(config.autoApproveOrigins ?? []),
    pendingRequests: new Map(),
  };
  walletSessions.set(uuid, session);

  // Expose the request handler to the browser context
  await pageOrContext.exposeFunction(
    "hermesWalletRequest",
    async (request: {
      method: EIP1193RequestMethods;
      params?: EIP1193RequestParameters["params"];
      uuid: string;
      origin: string;
    }) => {
      return handleWalletRequest(request.method, request.params, request.uuid, request.origin);
    },
  );

  // Inject the wallet provider script
  await pageOrContext.addInitScript(
    ({ uuid, chainId }) => {
      // EIP-1193 Provider implementation
      const provider: EIP1193Provider = {
        request: async ({ method, params }) => {
          // Get the current origin
          const origin = window.location.origin;
          return await (window as any).hermesWalletRequest({ method, params, uuid, origin });
        },
        on: (event: string, listener: (...args: any[]) => void) => {
          window.addEventListener(`eip1193:${event}`, listener as EventListener);
        },
        removeListener: (event: string, listener: (...args: any[]) => void) => {
          window.removeEventListener(`eip1193:${event}`, listener as EventListener);
        },
      };

      // EIP-6963 Provider Info
      const info: EIP6963ProviderInfo = {
        uuid,
        name: "Hermes Wallet",
        icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='%234F46E5' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='10'/><path d='M12 6v12M6 12h12'/></svg>",
        rdns: "agent.hermes.wallet",
      };

      // Announce provider via EIP-6963
      function announceProvider() {
        const detail: EIP6963ProviderDetail = { info, provider };
        const event = new CustomEvent("eip6963:announceProvider", {
          detail: Object.freeze(detail),
        });
        window.dispatchEvent(event);
      }

      // Announce immediately
      announceProvider();

      // Re-announce when requested
      window.addEventListener("eip6963:requestProvider", () => {
        announceProvider();
      });

      // Also handle DOMContentLoaded for late injectors
      if (document.readyState === "loading") {
        window.addEventListener("DOMContentLoaded", announceProvider);
      }

      // Store chain ID for events
      let currentChainId = chainId;

      // Listen for chain changes from the host
      window.addEventListener("hermesWallet:chainChanged", ((event: CustomEvent) => {
        if (event.detail?.chainId && event.detail.chainId !== currentChainId) {
          currentChainId = event.detail.chainId;
          // provider.emit?.("chainChanged", currentChainId);
        }
      }) as EventListener);
    },
    { uuid, chainId: `0x${session.chain.id.toString(16)}` },
  );

  return uuid;
}

// Per-method handlers. Each has a literal-typed return, so internal returns are
// structurally checked against the EIP-1193 schema. The router below assembles
// them with a single-step `as` cast per case (TMethod doesn't narrow in a switch
// on a generic value, so dispatch-edge casts are unavoidable).

type ApprovalRequiredMethod =
  | "wallet_sendTransaction"
  | "eth_sendTransaction"
  | "personal_sign"
  | "eth_signTypedData_v4";

async function handleEthRequestAccounts(
  session: WalletSession,
  origin: string,
  requestId: string,
): Promise<EIP1193RequestResult<"eth_requestAccounts">> {
  if (session.approvedOrigins.has(origin)) {
    session.connected = true;
    return session.account ? [session.account.address] : [];
  }
  return new Promise<EIP1193RequestResult<"eth_requestAccounts">>((resolve, reject) => {
    const pending: PendingRequest<"eth_requestAccounts"> = {
      id: requestId,
      method: "eth_requestAccounts",
      params: undefined,
      origin,
      resolve: (result) => {
        session.approvedOrigins.add(origin);
        session.connected = true;
        resolve(result as EIP1193RequestResult<"eth_requestAccounts">);
      },
      reject,
      timestamp: Date.now(),
    };
    session.pendingRequests.set(requestId, pending);
    if (requestCallback) {
      requestCallback(pending);
    } else {
      reject(new Error("Wallet not ready - no approval handler registered"));
    }
  });
}

function handleEthAccounts(session: WalletSession): EIP1193RequestResult<"eth_accounts"> {
  return session.connected && session.account ? [session.account.address] : [];
}

async function handleApprovalRequiredMethod<M extends ApprovalRequiredMethod>(
  method: M,
  params: EIP1193RequestParameters<M>["params"],
  session: WalletSession,
  origin: string,
  requestId: string,
): Promise<EIP1193RequestResult<M>> {
  return new Promise<EIP1193RequestResult<M>>((resolve, reject) => {
    // The outer Promise's `resolve` is typed `(v: EIP1193RequestResult<M>) => void`,
    // but `Extract<..., {Method: M}>["ReturnType"]` doesn't simplify to itself when
    // M is a generic — TS treats each occurrence as a deferred type.
    const widenedResolve = resolve as (v: unknown) => void;
    const pending: PendingRequest<M> = {
      id: requestId,
      method,
      params,
      origin,
      resolve: widenedResolve,
      reject,
      timestamp: Date.now(),
    };
    // Map is typed against the full method union; a PendingRequest<M> is one arm-subset
    // of that union but TS doesn't reduce it, so a single-step `as` is needed.
    session.pendingRequests.set(requestId, pending as PendingRequest);
    if (requestCallback) {
      requestCallback(pending as PendingRequest);
    } else {
      reject(new Error("Wallet not ready - no approval handler registered"));
    }
  });
}

function handleSwitchChain(
  params: EIP1193RequestParameters<"wallet_switchEthereumChain">["params"],
  session: WalletSession,
): EIP1193RequestResult<"wallet_switchEthereumChain"> {
  const chainId = params?.[0]?.chainId;
  if (chainId) {
    session.chain = getChain(chainId);
    // Note: dApps listening on provider.on("chainChanged") will NOT be notified
    // until we dispatch the page-side `piWallet:chainChanged` CustomEvent (see B4).
  }
  return null;
}

function handleGetPermissions(): EIP1193RequestResult<"wallet_getPermissions"> {
  return [];
}

function handleRequestPermissions(): EIP1193RequestResult<"wallet_requestPermissions"> {
  // Synthetic permission shape — see B5 in the maintainer review: this currently
  // always returns granted without checking real approval state. The full shape
  // satisfies viem's WalletPermission type so the compiler verifies the contract.
  return [
    {
      parentCapability: "eth_accounts",
      caveats: [],
      date: Date.now(),
      id: randomUUID(),
      invoker: "https://pi.wallet" as `http://${string}` | `https://${string}`,
    },
  ];
}

async function handlePassThrough<TMethod extends EIP1193RequestMethods>(
  method: TMethod,
  params: EIP1193RequestParameters<TMethod>["params"],
  session: WalletSession,
): Promise<EIP1193RequestResult<TMethod>> {
  if (!session.account) {
    throw new Error("No account configured");
  }
  const client = createWalletClient({
    account: session.account,
    chain: session.chain,
    transport: session.transports[session.chain.id] ?? http(),
  });
  // transport.request is schema-agnostic; the cast pins it back to the inferred result.
  return (await client.transport.request({ method, params })) as EIP1193RequestResult<TMethod>;
}

async function handleWalletRequest<TMethod extends EIP1193RequestMethods>(
  method: TMethod,
  params: EIP1193RequestParameters<TMethod>["params"],
  uuid: string,
  origin: string,
): Promise<EIP1193RequestResult<TMethod>> {
  const session = walletSessions.get(uuid);
  if (!session) {
    throw new Error("Wallet session not found");
  }

  const requestId = randomUUID();

  switch (method) {
    case "eth_requestAccounts":
      return handleEthRequestAccounts(session, origin, requestId) as Promise<
        EIP1193RequestResult<TMethod>
      >;
    case "eth_accounts":
      return handleEthAccounts(session) as EIP1193RequestResult<TMethod>;
    // https://eips.ethereum.org/EIPS/eip-5792 support
    case "wallet_sendTransaction":
    case "eth_sendTransaction":
    case "personal_sign":
    case "eth_signTypedData_v4":
      return handleApprovalRequiredMethod(
        method,
        params as EIP1193RequestParameters<ApprovalRequiredMethod>["params"],
        session,
        origin,
        requestId,
      ) as Promise<EIP1193RequestResult<TMethod>>;
    case "wallet_switchEthereumChain":
      return handleSwitchChain(
        params as EIP1193RequestParameters<"wallet_switchEthereumChain">["params"],
        session,
      ) as EIP1193RequestResult<TMethod>;
    case "wallet_getPermissions":
      return handleGetPermissions() as EIP1193RequestResult<TMethod>;
    case "wallet_requestPermissions":
      return handleRequestPermissions() as EIP1193RequestResult<TMethod>;
    default:
      return handlePassThrough(method, params, session);
  }
}

// Called by the extension to set up the approval handler
export function setRequestHandler(handler: (request: PendingRequest) => Promise<unknown>): void {
  requestCallback = handler;
}

// Get pending requests for a session
export function getPendingRequests(sessionId: string): PendingRequest[] {
  const session = walletSessions.get(sessionId);
  if (!session) return [];
  return Array.from(session.pendingRequests.values());
}

// Approve a pending request
export async function approveRequest(
  sessionId: string,
  requestId: string,
  result?: unknown,
): Promise<{ success: true; result: unknown } | { success: false; error: string }> {
  const session = walletSessions.get(sessionId);
  if (!session) {
    return { success: false, error: "Session not found" };
  }

  const request = session.pendingRequests.get(requestId);
  if (!request) {
    return { success: false, error: "Request not found - may have been already handled" };
  }

  session.pendingRequests.delete(requestId);

  try {
    if (request.method === "eth_requestAccounts") {
      const addresses = session.account ? [session.account.address] : [];
      request.resolve(addresses);
      return { success: true, result: addresses };
    } else if (request.method === "eth_sendTransaction" && session.account) {
      // Sign and send the transaction
      const txParams = request.params[0];
      const client = createWalletClient({
        account: session.account,
        chain: session.chain,
        transport: session.transports[session.chain.id] ?? http(),
      });
      const hash = await client.sendTransaction({
        to: txParams.to,
        data: txParams.data,
        value: txParams.value ? BigInt(txParams.value) : undefined,
      });
      request.resolve(hash);
      return { success: true, result: hash };
    } else if (request.method === "personal_sign" && session.account) {
      const message = request.params[0];
      const signature = await session.account.signMessage({
        message: { raw: message },
      });
      request.resolve(signature);
      return { success: true, result: signature };
    } else if (request.method === "eth_signTypedData_v4" && session.account) {
      // EIP-712 typed-data signing (SIWE, Permit2, Seaport, Safe, DAO votes, ...).
      // params[1] is the typed data as a JSON string (or already-parsed object).
      const raw = request.params[1];
      const typed = typeof raw === "string" ? JSON.parse(raw) : raw;
      // viem derives the EIP712Domain type from `domain`; passing it in `types` errors.
      const { EIP712Domain: _domain, ...types } = typed.types;
      const signature = await session.account.signTypedData({
        domain: typed.domain,
        types,
        primaryType: typed.primaryType,
        message: typed.message,
      });
      request.resolve(signature);
      return { success: true, result: signature };
    } else {
      // Method not in the special-cased set above. resolve is now widened to
      // (v: unknown) => void at the PendingRequest definition, so no cast needed.
      request.resolve(result);
      return { success: true, result };
    }
  } catch (e) {
    // Extract a clean error message for the dApp
    const errorMessage = e instanceof Error ? e.message : String(e);

    // Reject the dApp's promise with a clean error
    request.reject(new Error(errorMessage));

    // Return failure so the tool can report it properly
    return { success: false, error: errorMessage };
  }
}

// Reject a pending request - returns success/failure instead of throwing
export function rejectRequest(
  sessionId: string,
  requestId: string,
  reason?: string,
): { success: true } | { success: false; error: string } {
  const session = walletSessions.get(sessionId);
  if (!session) {
    return { success: false, error: "Session not found" };
  }

  const request = session.pendingRequests.get(requestId);
  if (!request) {
    return { success: false, error: "Request not found - may have been already handled" };
  }

  session.pendingRequests.delete(requestId);
  request.reject(new Error(reason ?? "User rejected request"));
  return { success: true };
}

// Update session with new account
export function setSessionAccount(sessionId: string, account: LocalAccount): void {
  const session = walletSessions.get(sessionId);
  if (session) {
    session.account = account;
  }
}

// Get session status
export function getSessionStatus(sessionId: string): {
  connected: boolean;
  address: string | undefined;
  chainId: number;
  pendingCount: number;
} | null {
  const session = walletSessions.get(sessionId);
  if (!session) return null;
  return {
    connected: session.connected,
    address: session.account?.address,
    chainId: session.chain.id,
    pendingCount: session.pendingRequests.size,
  };
}

// Clean up session
export function removeSession(sessionId: string): void {
  walletSessions.delete(sessionId);
}

function getChain(chainIdHex?: string): Chain {
  if (!chainIdHex) return chains.mainnet;
  const chainId = parseInt(chainIdHex, 16);
  for (const chain of Object.values(chains)) {
    if ("id" in chain && chain.id === chainId) {
      return chain;
    }
  }
  return chains.mainnet;
}

// Type definitions for EIP standards
interface EIP6963ProviderInfo {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
}

interface EIP6963ProviderDetail {
  info: EIP6963ProviderInfo;
  provider: EIP1193Provider;
}
