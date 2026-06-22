/**
 * @exp-lifi-checkout/core - headless Intent Checkout for the LI.FI Intents API.
 *
 * The real surface lands issue by issue (see the lifi-checkout Linear backlog):
 *   IC-2 branded domain types + units
 *   IC-3 EIP-7930 interoperable address codec
 *   IC-4 StandardOrder ABI tuple + deterministic orderId
 *   IC-5 checkout-session FSM (the spine)
 *   IC-6 LI.FI Intents API client
 *   IC-7 viem wallet adapter (the seam)
 *   IC-8 EscrowStrategy (approve -> open -> watch Open)
 *   IC-9 createCheckout() orchestrator
 *
 * Keep the package shape: in-repo consumers resolve this raw `./src/index.ts`;
 * the npm tarball ships `./dist` via publishConfig.
 */

/** Library version marker. Real exports replace this in later issues. */
export const VERSION = "0.0.0" as const;

export * from "./types.js";
export * from "./codec.js";
