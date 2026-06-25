import {
  concat,
  getAddress,
  hexToNumber,
  numberToHex,
  slice,
  encodeAbiParameters,
  encodePacked,
  keccak256,
} from "viem";
import type { Address, ChainId, Hex, OrderId, StandardOrder } from "./types";
import { STANDARD_ORDER_ABI } from "./examples";

/**
 * (EVM only)
 */
export function encodeInteropAddress(chainId: ChainId, address: Address): Hex {
  // or: size(address) !== 20 (size is an import from viem, for hex comparisons)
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

/**
 * This is used when calling `open(bytes calldata order)` on the escrow settler
 * contract.
 */
export function encodeStandardOrder(order: StandardOrder): Hex {
  /**
     * tuple(
        address user, uint256 nonce, uint256 originChainId,
        uint32 expires, uint32 fillDeadline, address inputOracle,
        uint256[] inputs,
        
     */
  return encodeAbiParameters(
    /** params */
    STANDARD_ORDER_ABI,
    /** the actual values */
    [order],
  ) as Hex;
}

/**
 * abi.encodePacked -> encodePacked
 * abi.encode -> encodeAbiParameters
 */
export function computeOrderId(order: StandardOrder, settler: Address): OrderId {
  const inputsHash = keccak256(encodePacked(["uint256[2][]"], [order.inputs]));
  const outputBytes = encodeAbiParameters(
    [
      {
        name: "outputs",
        type: "tuple[]",
        components: [
          {
            name: "oracle",
            type: "bytes32",
          },
          {
            name: "settler",
            type: "bytes32",
          },
          {
            name: "chainId",
            type: "uint256",
          },
          {
            name: "token",
            type: "bytes32",
          },
          {
            name: "amount",
            type: "uint256",
          },
          {
            name: "recipient",
            type: "bytes32",
          },
          {
            name: "call",
            type: "bytes",
          },
          {
            name: "context",
            type: "bytes",
          },
        ],
      },
    ],
    [order.outputs],
  );
  return keccak256(
    encodePacked(
      [
        "uint256",
        "address",
        "address",
        "uint256",
        "uint32",
        "uint32",
        "address",
        "bytes32",
        "bytes",
      ],
      [
        order.originChainId,
        settler,
        order.user,
        order.nonce,
        order.expires,
        order.fillDeadline,
        order.inputOracle,
        inputsHash,
        outputBytes,
      ],
    ),
  ) as OrderId;
}
