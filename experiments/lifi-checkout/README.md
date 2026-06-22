# lifi-checkout (Intent Checkout)

A drop-in checkout button + headless core for the LI.FI Intents API: turn
"pay 100 USDC to address X on chain Y" into a settled cross-chain intent, from
any token the payer holds, with optional gasless execution.

This experiment is built as a learning artifact. The code is handwritten issue
by issue from the `lifi-checkout` Linear backlog (logical IDs IC-1..IC-12); each
issue teaches a concept (TypeScript, EVM/protocol, viem/wallets, the LI.FI
Intents API) before any code is written. See `teach/` for the learning workspace.

## Surfaces

```
lifi-checkout/
  core/    @exp-lifi-checkout/core   headless engine: codec, FSM, strategies, API client (IC-1..IC-9)
  react/   @exp-lifi-checkout/react  <CheckoutButton/> + useCheckout() hook         (IC-10, IC-11)
  web/     @exp-lifi-checkout/web    Vite testnet demo against order-dev.li.fi      (IC-12)
  teach/   learning workspace (not a pnpm workspace): MISSION, lessons, references, learning records
```

Only `core/` exists today (IC-1). `react/` and `web/` are added when their
issues are reached.

## Commands

- `just exp lifi-checkout typecheck` / `test` - run a verb across the experiment
- `just exp-check lifi-checkout` - typecheck + test the whole experiment
- `just exp-build lifi-checkout` - build publishable workspaces (publish only)

## Conventions

Standard experiment shape (see `experiments/_template/README.md`): every
workspace is `@exp-lifi-checkout/<surface>`, zero-build internally (`exports`
points at raw `./src/index.ts`), build only to publish via tsdown +
`publishConfig`. `viem` (catalog) is a runtime dependency of `core`; when
`react`/`web` arrive, `react`/`viem` become `peerDependencies` there.

## Architecture (v0)

The spine is one checkout-session finite state machine
(`created -> quoting -> quoted -> funding -> filling -> settled`, plus
`requoting`, `refund_pending`, `refunded`, `failed`). The React button binds to
it; security invariants (what-you-see-is-what-you-sign) hang off its transitions.
v0 ships the escrow funding flow (approve -> `open()` on InputSettlerEscrow ->
solvers pick up the `Open` event) on testnet.

Full system design lives in the `lifi-checkout` Linear project.
