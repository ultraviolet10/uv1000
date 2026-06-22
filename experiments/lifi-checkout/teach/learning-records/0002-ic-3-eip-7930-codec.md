# EIP-7930 interoperable address codec (IC-3)

Built a byte-level encoder/decoder for EIP-7930 interoperable addresses (EVM profile): version + chainType + length-prefixed chain reference + length-prefixed address. Handwrote `encodeInteropAddress`/`decodeInteropAddress` in `core/src/codec.ts`, validated against real fixtures (Base, Arbitrum, mainnet) and both throw branches.

**Evidence:** `core/src/codec.ts` + `core/src/__tests__/codec.test.ts`, 11 tests green under `just exp-check lifi-checkout`. Coverage includes the mainnet one-byte chain reference (proving variable-length handling), encode/decode round-trip, and tampered version/chainType rejection. Both functions exported via `index.ts`.

**Misconceptions corrected / non-obvious wins (predict future stumbles):**

- Length fields are dynamic and load-bearing: `ChainReferenceLength` is read before slicing the reference. Never hardcode `02`; chain ids range from 1 byte (mainnet 1, Optimism 10) to 2 (Base 8453, Arbitrum 42161).
- `toHex(420)` returns `"0x1a4"` (odd nibble count, NOT byte-aligned). Must use the `size` option (`numberToHex(value, { size })`) to get whole big-endian bytes.
- viem `slice(hex, start, end)` uses BYTE offsets, start inclusive / end exclusive. `size("0xa4") === 1`.
- `getAddress` returns EIP-55 checksummed casing, so encode-then-decode yields canonical casing; `toStrictEqual` compares against the checksummed form.
- Re-learned the `toThrow` wrapper rule the hard way: a decode that correctly threw failed the test because the call was not wrapped in `() =>`. Tell: the raw error message is the failure, not a matcher diff.

**Implications for next sessions:** the codec consumes the IC-2 `Address`/`ChainId`/`Hex` brands and now feeds IC-4, where these interop addresses are embedded in the StandardOrder ABI tuple and the deterministic orderId. The byte-assembly muscle (concat, size, slice, numberToHex with size) carries directly into IC-4's `encodeAbiParameters` + `keccak256` work. Open question still to resolve at IC-6: does LI.FI accept minimal-length chain references for 1-byte chains, or expect a fixed width? Docs only show 2-byte examples.
