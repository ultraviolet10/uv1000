import { concat, getAddress, hexToNumber, numberToHex, slice } from "viem";
import type { Address, ChainId, Hex } from "./types";

/**
 * (EVM only)
 */
export function encodeInteropAddress(chainId: ChainId, address: Address): Hex {
  // or: size(address) !== 20 (size is an import from viem)
  if (address.length !== 42) throw new Error("idk they said there's an error to be thrown here");

  const version = "0x0001";
  const chainType = "0x0000";
  const refLen = Math.ceil(chainId.toString(16).length / 2); // silent lad
  const ref = numberToHex(chainId, { size: refLen });
  const refLenByte = numberToHex(refLen, { size: 1 });
  const addressLenByte = numberToHex(20, { size: 1 });
  return concat([version, chainType, refLenByte, ref, addressLenByte, address]) as Hex;
}

export function decodeInteropAddress(hex: Hex): { chainId: ChainId; address: Address } {
  const version = slice(hex, 0, 2); // assert === "0x0001"
  const chainType = slice(hex, 2, 4); // assert === "0x0000"
  if (version !== "0x0001" || chainType !== "0x0000")
    throw new Error("version | chainType mismatch, invalid payload");

  const refLen = hexToNumber(slice(hex, 4, 5));
  const chainId = hexToNumber(slice(hex, 5, 5 + refLen)) as ChainId;
  const addrLen = hexToNumber(slice(hex, 5 + refLen, 6 + refLen));
  const address = getAddress(slice(hex, 6 + refLen, 6 + refLen + addrLen)) as Address;

  return { chainId, address };
}
