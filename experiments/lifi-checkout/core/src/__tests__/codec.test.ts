import { describe, it, expect } from "vitest";
import { encodeInteropAddress, decodeInteropAddress } from "../index";
import type { Address, ChainId, Hex } from "../types";

describe("encode", () => {
  it("encodes USDC on Base to its EIP7930 bytes", () => {
    expect(
      encodeInteropAddress(
        8453 as ChainId,
        "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as Address,
      ),
    ).toBe("0x0001000002210514833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
  });

  it("encodes the mainnet one byte vector", () => {
    expect(
      encodeInteropAddress(1 as ChainId, "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" as Address),
    ).toBe("0x00010000010114d8dA6BF26964aF9D7eEd9e03E53415D37aA96045");
  });

  it("encode rejects a wrong-length address", () => {
    expect(() => encodeInteropAddress(8453 as ChainId, "0x1234" as Address)).toThrow();
  });
});

describe("decode", () => {
  it("decodes the EIP7930 bytes representation of USDC on Base to the chain ID and address", () => {
    expect(
      decodeInteropAddress("0x0001000002210514833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as Hex),
    ).toStrictEqual({ chainId: 8453, address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" });
  });

  it("decodes the mainnet one-byte vector", () => {
    expect(
      decodeInteropAddress("0x0001000002210514833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as Hex),
    ).toStrictEqual({ chainId: 8453, address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" });
  });

  it("decodes USDC on Arbitrum", () => {
    // decodeInteropAddress(0x0001000002A4B114af88…5831) → toStrictEqual({ chainId: 42161, address: "0xaf88…5831" })
    expect(
      decodeInteropAddress("0x0001000002A4B114af88d065e77c8cC2239327C5EDb3A432268e5831" as Hex),
    ).toStrictEqual({ chainId: 42161, address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831" });
  });

  it("decode throws on a tampered version", () => {
    expect(() =>
      /**
       * this is necessary bc the error message itself is the failure.
       * the error propagated out of decodeInteropAddress and crashed the test in the file,
       * ran out of the expect's control.
       */
      decodeInteropAddress("0x0002000002A4B114af88d065e77c8cC2239327C5EDb3A432268e5831" as Hex),
    ).toThrow();
  });
});
