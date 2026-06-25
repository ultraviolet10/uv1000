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
- [Track Order Status](https://docs.li.fi/lifi-intents/intents-api/track-status)
  The exact `orderIdentifier` keccak256 preimage, on-chain events (Open/OutputFilled/Finalised/Refunded),
  and the /orders/status response shape + lifecycle. Use for: IC-4 (orderId), IC-6/IC-8/IC-9 (status, events).
- [Architecture overview](https://docs.li.fi/lifi-intents/architecture/overview)
  Settlers, oracles, deployed contract addresses per chain. Use for: IC-8 (InputSettlerEscrow address).
- [Architecture: Settlement](https://docs.li.fi/lifi-intents/architecture/settlement)
  StandardOrder + MandateOutput Solidity structs, escrow vs Compact, output settlers, auction context. Use for: IC-4, IC-8.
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

### Ethereum standards (EVM / protocol research)

- [ERC-7930: Interoperable Addresses](https://eips.ethereum.org/EIPS/eip-7930)
  Authoritative byte layout + worked examples (mainnet 1-byte ref, Solana, chain-agnostic). Use for: IC-3 encode/decode, and anywhere user/asset/receiver are built.
- [ERC-7930 discussion (Ethereum Magicians)](https://ethereum-magicians.org/t/erc-7930-interoperable-addresses/23365)
  Rationale + decoder edge cases (e.g. why ChainReferenceLength and AddressLength must not both be zero). Use for: IC-3 validation.
- [CAIP-350: Cross-Chain Address Serialization (PR #350)](https://github.com/ChainAgnostic/CAIPs/pull/350)
  The per-namespace profile ERC-7930 defers to; defines how the EVM chain reference + address are serialized. Use for: IC-3 the exact EVM rule.
- [interopaddress.com](https://interopaddress.com)
  Friendly hub for ERC-7930 + ERC-7828 with an interactive playground and SDK. Use for: sanity-checking encodings (IC-3).
- [ERC-7828: Human-readable Interoperable Names](https://ethereum-magicians.org/t/erc-7828-chain-specific-addresses-using-ens/21930)
  ENS/text layer atop 7930 (e.g. `addr@eip155:1#checksum`). Out of v0 scope; context for display.
- [OIF contracts (oif-contracts)](https://github.com/openintentsframework/oif-contracts)
  Canonical Solidity: `InputSettlerEscrow`, `StandardOrder`/`MandateOutput` structs, `open()`. Ground
  truth for exact ABI types when the prose docs are ambiguous (e.g. `uint256[2][] inputs`). Use for: IC-4, IC-8.
- [ERC-7683: Cross-Chain Intents](https://eips.ethereum.org/EIPS/eip-7683)
  The intents standard the Open Intents Framework / LI.FI Intents align with: orders, solvers, payloads, interop addresses. Use for: IC-4/IC-5 mental model.
- [ERC-7786: Cross-Chain Messaging Gateway](https://eips.ethereum.org/EIPS/eip-7786)
  Another consumer of ERC-7930 + CAIP-350; useful cross-check on canonical-encoding handling. Context only.
- [viem utilities](https://viem.sh/docs/utilities/toHex)
  toHex, padHex, size, concat, slice, hexToNumber/hexToBigInt, getAddress (IC-3); keccak256, encodeAbiParameters (IC-4).

## Wisdom (Communities)

- (To find.) LI.FI developer/community channels and the Open Intents Framework
  community. Record once located.

## Gaps (resolve live when the issue is reached, then move up to Knowledge)

- EIP-7930 byte layout: RESOLVED, see ERC-7930 spec + LI.FI api-overview above (IC-3).
  Open sub-question: does LI.FI accept minimal-length chain references for 1-byte chains
  (mainnet, Optimism), or expect a fixed width? Docs only show 2-byte examples; verify at IC-6.
- StandardOrder ABI tuple: the LI.FI quickstart shows it as
  `tuple(address user, uint256 nonce, uint256 originChainId, uint32 expires, uint32 fillDeadline,
address inputOracle, uint256[] inputs, tuple(bytes32 oracle, bytes32 settler, uint256 chainId,
bytes32 token, uint256 amount, bytes32 recipient, bytes call, bytes context)[] outputs)`.
  Pin/confirm exact field order + types against create-and-submit when starting IC-4.
- Deterministic orderId hashing preimage (IC-4): RESOLVED, see track-status `orderIdentifier`:
  `keccak256(encodePacked(block.chainid, settler, user, nonce, expires, fillDeadline, inputOracle,
keccak256(encodePacked(inputs)), abiEncode(outputs)))`. Outer packed; inputs hashed; outputs abi.encoded.
- RESOLVED (IC-4): `inputs` is `uint256[2][]` (array of `[tokenId, amount]` pairs). Ground truth =
  OIF contract struct `StandardOrder` in oif-contracts `src/input/types/StandardOrderType.sol`
  (declares `uint256[2][] inputs`), corroborated by live testnet data (`order-dev.li.fi/orders`
  returns nested pairs). The LI.FI docs prose saying `uint256[]` (settlement, quickstart tuple) is
  imprecise. Confirmed 2026-06-25 via playbook steps 1 + 2.
- InputSettlerEscrow `open(bytes calldata order)` confirmed in quickstart; pin the deployed
  settler address per chain (architecture overview) + the Open event signature for IC-8.
- POST /quote/request exact-output request/response schema, failureHandling,
  validUntil, fillDeadline vs expires: see request-quote above; pin exact-output shape (IC-5, IC-6).
- GET /orders/status response shape + lifecycle states (IC-6, IC-9).
- viem: encodeAbiParameters, keccak256, concat/padHex, watchContractEvent,
  WalletClient vs PublicClient, EIP-6963 discovery, EIP-5792 sendCalls (IC-3,4,7,8,12).
