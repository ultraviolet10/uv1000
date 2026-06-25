# StandardOrder encoding + deterministic orderId (IC-4)

Built `encodeStandardOrder` (the open() ABI tuple) and `computeOrderId` (the keccak256 preimage) in `core/src/codec.ts`, and validated `computeOrderId` against a real on-chain order.

**Evidence:** `codec.test.ts` gold test reproduces a live order's `onChainOrderId` (`0x82462394...97d53d2c`, an Arbitrum -> Base order from `order-dev.li.fi`); `encodeStandardOrder` round-trips through `decodeAbiParameters`; `just exp-check lifi-checkout` green (13 tests). Fixture in `examples.ts`; `STANDARD_ORDER_ABI` extracted as a shared `as const`.

**Misconceptions corrected / non-obvious wins:**

- `encodePacked(types: string[])` vs `encodeAbiParameters(params: object[])`: same positional shape, but the first arg differs (type strings vs `{name,type,components}` objects) and the output differs (packed/tight vs padded 32-byte words). The orderId outer is `encodePacked`; `outputs` is `abi.encode`; `inputs` is hashed via `keccak256(encodePacked(...))`.
- The orderId preimage binds `block.chainid` + the settler (`address(this)`), neither of which is in the `StandardOrder` struct, so an off-chain precompute must supply them. `order.originChainId` is NOT read on-chain (the hash uses `block.chainid`); a 2-arg `computeOrderId(order, settler)` that reads `order.originChainId` conflates the two (correct only because they are equal for valid orders).
- `inputs` is `uint256[2][]` (pairs), confirmed via the oif-contracts `StandardOrderType.sol` struct + live API data; the docs prose `uint256[]` is imprecise.
- `decodeAbiParameters` returns `address`-typed fields EIP-55 checksummed (bytes32 fields stay lowercase), so a round-trip `toEqual` needs checksummed fixture addresses. Brands are erased at runtime, so they never affect `toEqual`, the failure was pure casing, not branding.
- The strongest correctness test is reproducing a real `onChainOrderId` (chain truth), not a self-captured snapshot.
- There is no first-party LI.FI Intents/order explorer; tracking is the order server API (`/orders`, `/orders/status`) or chain block explorers via the tx hashes.

**Implications for next sessions:** `encodeStandardOrder` feeds IC-8 (`open()` calldata); `computeOrderId`'s precompute feeds IC-5 (the `quoted` state carries the orderId) and IC-9 (idempotent recovery). The `MandateOutput.call` field is the API's `callbackData` (logged on UV1-10 for IC-6). Open item still: the nonce-sensitivity negative test is an optional regression guard, not yet written.
