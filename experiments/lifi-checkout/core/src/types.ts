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
