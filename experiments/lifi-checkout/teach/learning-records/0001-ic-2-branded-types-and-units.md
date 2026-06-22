# Branded types, smart constructors, and token units (IC-2)

Demonstrated working understanding of nominal-via-brand typing in TypeScript: built `Brand<T,B>` with a `unique symbol`, branded `Address`/`ChainId`/`Hex`/`Nonce`/`OrderId`, and the `TokenAmount` `{ raw, decimals }` pair, each minted only through a validating smart constructor. Wired token-unit conversion via viem `parseUnits`/`formatUnits` and proved it with a round-trip test.

**Evidence:** `core/src/types.ts` + `core/src/__tests__/types.test.ts` green under `just exp-check lifi-checkout`. The `@ts-expect-error` brand guard, the parse/format round-trip, and the throwing smart constructors all pass.

**Misconceptions corrected (predict future stumbles):**

- Template literal types need `${string}` interpolation, not literal `<string>` text. Easy to write a valid-but-useless type the compiler will not flag.
- `Number.isNaN`/`parseFloat` are not integer validators; the integer check is `Number.isInteger`. Types catch category errors, not logic errors.
- The `() =>` wrapper is only for `toThrow` (deferred call so the matcher can catch the throw). Value matchers (`toBe`/`toEqual`) take the already-computed value. Symptom of getting this wrong: `Received: [Function anonymous]`.
- An exported function returning an unexported type compiles under `tsc --noEmit` because no `.d.ts` is generated; it would surface on declaration emit (tsdown build).

**Implications for next sessions:** the `Address` brand and `TokenAmount` are now the inputs IC-3 (EIP-7930) and IC-4 (StandardOrder) build on. The brand + smart-constructor discipline is the template for the codec layer. Open convention nit to carry: core is node-run, so relative imports should use `.js` extensions per CLAUDE.md (`./types.js`, `../index.js`).
