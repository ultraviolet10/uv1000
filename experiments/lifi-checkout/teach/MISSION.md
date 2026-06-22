# Mission: Intent Checkout on the LI.FI Intents API

## Why

Build a public, working drop-in checkout button + headless core for the LI.FI
Intents API, handwritten end to end, that doubles as proof of fit for the LI.FI
Senior Full-Stack (Checkout) role. The deeper goal is to actually learn the full
stack it touches (advanced TypeScript, EVM/protocol encoding, viem/wallets, and
the live Intents API), not just produce a demo.

## Success looks like

- Explain and hand-encode an EIP-7930 interoperable address and a StandardOrder
  ABI tuple, and precompute its deterministic orderId, without reference.
- Model the checkout lifecycle as a discriminated-union state machine where
  illegal transitions fail to compile, and explain why that is the system's spine.
- Drive a real cross-chain payment on testnet (order-dev.li.fi) from a handwritten
  `<CheckoutButton/>`: request quote, approve, open() on the escrow settler, watch
  the Open event, track to Settled.
- Read the LI.FI Intents docs directly to answer a protocol question, citing the
  exact page and section, rather than guessing from memory.

## Constraints

- I handwrite all code. Agents and Linear issues teach and give instructions only,
  never write code. Pair-debugging on request is welcome; proactive review is not.
- Every concept and API decision is grounded in the live LI.FI Intents docs
  (Tavily MCP), deep-linked to the exact section.
- Zero-build TypeScript monorepo conventions (see repo CLAUDE.md). No emdashes.
- v0 scope first: escrow flow, in-memory sessions, testnet. Gasless/Compact,
  server tier, and EIP-712 path are later.

## Out of scope (for now)

- The server tier (sessions service, webhooks, reconciler, refund claimer).
- The Compact/gasless funding path and EIP-712 signing.
- Non-EVM payers, aggregator fallback, hosted checkout page, subscriptions.
