import { formatUnits, parseUnits } from "viem";

/**
 * A nominal system treats each named type as distinct even when the data is identical.
 * TypeScript has no nominal types built in, but you can simulate them with a brand:
 * a phantom tag that exists only in the type system.
 */
declare const brand: unique symbol;

type Brand<T, B> = T & { [brand]: B };

/**
 * Brands: ChainId, Hex, Nonce, and TokenAmount (the { raw, decimals } pair).
 */

export type ChainId = Brand<number, "ChainId">;
export type Hex = Brand<`0x${string}`, "Hex">;
export type Nonce = Brand<bigint, "Nonce">;
export type OrderId = Brand<`0x${string}`, "OrderId">;
export type Address = Brand<`0x${string}`, "Address">;
export type TokenAmount = { raw: bigint; decimals: number };

export function toAddress(s: string): Address {
  if (!/^0x[0-9a-fA-F]{40}$/.test(s)) throw new Error("bad address");
  return s as Address;
}

export function toChainId(s: string): ChainId {
  const n = Number(s);
  if (Number.isInteger(n) && n > 0) {
    return n as ChainId;
  }
  throw new Error("bad chain ID");
}

export function parseTokenAmount(human: string, decimals: number): TokenAmount {
  const raw = parseUnits(human, decimals);
  return { raw, decimals };
}

export function formatTokenAmount(a: TokenAmount): string {
  return formatUnits(a.raw, a.decimals);
}

export type StandardOrder = {
  user: Address; // owner of inputs; refund recipient if unfilled
  nonce: bigint; // unique per order
  originChainId: bigint; // chain the intent originates on
  expires: number; // uint32 unix; after this, refundable
  fillDeadline: number; // uint32 unix; solver cutoff. MUST be < expires
  inputOracle: Address; // oracle on origin chain; matches outputs[].oracle
  inputs: [bigint, bigint][]; // [tokenId (address as uint256), amount] pairs
  outputs: MandateOutput[];
};

export type MandateOutput = {
  oracle: Hex; // bytes32 (zero-padded address)
  settler: Hex; // bytes32
  chainId: bigint;
  token: Hex; // bytes32
  amount: bigint;
  recipient: Hex; // bytes32
  call: Hex; // bytes (0x = none)
  context: Hex; // bytes (0x = limit order, no auction)
};
