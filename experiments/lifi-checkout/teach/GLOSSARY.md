# Glossary

Shared vocabulary across lessons. EVM/protocol terms should track the LI.FI Intents
[glossary](https://docs.li.fi/lifi-intents/knowledge-database/glossary); TypeScript terms are ours.

## TypeScript

- **Structural typing**: TS's default. Types match by shape, not name. Two aliases over `string` are interchangeable.
- **Nominal typing**: each named type is distinct even with identical data. TS has none built in; brands simulate it.
- **Branded type**: a base type intersected with a phantom tag (`T & { [brand]: B }`) that exists only at compile time.
- **Smart constructor**: the single trusted function that validates an input then asserts a brand. The only place an `as Brand` cast belongs.

## Token units

- **Smallest unit**: the integer an ERC-20 amount is stored as on-chain; there is no decimal point on-chain.
- **Decimals**: the token-specific base-10 exponent (USDC 6, ETH 18). Meaningless to separate from the raw amount.
- **TokenAmount**: our domain type, `{ raw: bigint; decimals: number }`. The pair always travels together.
- **parseUnits / formatUnits**: viem converters. `parseUnits(string, exponent) -> bigint`; `formatUnits(bigint, exponent) -> string`.
