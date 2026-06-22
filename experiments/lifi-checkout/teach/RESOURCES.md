# Intent Checkout Resources

All LI.FI links verified live on 2026-06-22. Always deep-link the exact section
for a concept (via Tavily MCP), never the docs root. Never trust parametric
memory for this API: it is weeks old and schemas churn.

## Knowledge

### LI.FI Intents (primary, canonical)

- [Introduction](https://docs.li.fi/lifi-intents/introduction)
  Entry point. Use for: what Intents is, the intent/solver marketplace framing.
- [Quickstart](https://docs.li.fi/lifi-intents/quickstart)
  The 5-minute escrow flow (quote -> approve -> open -> track). Use for: IC-6, IC-8.
- [Intents API overview](https://docs.li.fi/lifi-intents/intents-api/api-overview)
  Core endpoints, base URLs, auth, full order lifecycle. Use for: IC-6, IC-9.
- [Request a Quote](https://docs.li.fi/lifi-intents/intents-api/request-quote)
  POST /quote/request: pricing for an intent before constructing an order. Use for: IC-6.
- [Create and Submit Orders](https://docs.li.fi/lifi-intents/intents-api/create-and-submit)
  StandardOrder construction (inputs/outputs, fillDeadline, inputOracle/oracle, recipient,
  refund recipient), resource-lock choice, escrow `open`/`openFor` flow. The order server is
  a convenience layer, not required for on-chain orders. Use for: IC-4, IC-8.
- [Architecture overview](https://docs.li.fi/lifi-intents/architecture/overview)
  Settlers, oracles, deployed contract addresses per chain. Use for: IC-8 (InputSettlerEscrow address).
- [Glossary](https://docs.li.fi/lifi-intents/knowledge-database/glossary)
  Canonical terminology. Use for: keeping teach/GLOSSARY.md aligned. Adhere to these terms.
- [Authentication](https://docs.li.fi/lifi-intents/authentication)
  Integrator endpoints are keyless/unrestricted; API keys are solver-only. Use for: IC-6.
- [REST: GET /chains/supported](https://order.li.fi/docs#tag/bridge-api/GET/chains/supported)
  Capability discovery. Use for: IC-6.
- [REST: GET /routes](https://order.li.fi/docs#tag/bridge-api/GET/routes)
  Supported chain/asset pairs. Use for: IC-6, merchant-config validation.
- [Master doc index (llms.txt)](https://docs.li.fi/llms.txt)
  Use for: resolving the exact page for a concept before teaching it.

## Wisdom (Communities)

- (To find.) LI.FI developer/community channels and the Open Intents Framework
  community. Record once located.

## Gaps (resolve live when the issue is reached, then move up to Knowledge)

- EIP-7930 interoperable address byte layout: exact spec/section (IC-3).
- StandardOrder ABI tuple exact field order + types: partly covered by create-and-submit
  above; pin the precise ABI tuple when starting IC-4.
- Deterministic orderId hashing preimage (IC-4).
- InputSettlerEscrow address + `open()` ABI + Open event signature: see architecture
  overview; pin exact section for IC-8.
- POST /quote/request exact-output request/response schema, failureHandling,
  validUntil, fillDeadline vs expires: see request-quote above; pin exact-output shape (IC-5, IC-6).
- GET /orders/status response shape + lifecycle states (IC-6, IC-9).
- viem: encodeAbiParameters, keccak256, concat/padHex, watchContractEvent,
  WalletClient vs PublicClient, EIP-6963 discovery, EIP-5792 sendCalls (IC-3,4,7,8,12).
