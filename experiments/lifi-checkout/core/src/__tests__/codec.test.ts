import { describe, it, expect } from "vitest";
import {
  encodeInteropAddress,
  decodeInteropAddress,
  encodeStandardOrder,
  computeOrderId,
} from "../index";
import type { Address, ChainId, Hex } from "../types";
import { exampleOrder, settler, STANDARD_ORDER_ABI } from "../examples";
import { decodeAbiParameters } from "viem";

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
      decodeInteropAddress("0x00010000010114d8dA6BF26964aF9D7eEd9e03E53415D37aA96045" as Hex),
    ).toStrictEqual({ chainId: 1, address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" });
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

describe("order encode / decode", () => {
  it("should round trip between encode <> decode", () => {
    const [decoded] = decodeAbiParameters(STANDARD_ORDER_ABI, encodeStandardOrder(exampleOrder));
    expect(decoded).toEqual(exampleOrder);
  });

  it("reproduces a real order's onchain orderId", () => {
    expect(computeOrderId(exampleOrder, settler)).toBe(
      "0x82462394d2066d9f09a484cdb1d96e58673fd4bddba4d277c620e14097d53d2c",
    );
  });

  /**
   * Optional follow-up (regression guard, not required for correctness):
   * add a negative test asserting a different `nonce` yields a different id
   * (clone exampleOrder, bump nonce, expect .not.toBe the gold id above). The
   * gold test already proves correctness against the chain; this only guards
   * against a future change that accidentally drops a field from the preimage.
   * Note: the originChainId "non-hashed field" test does NOT apply here, this
   * 2-arg computeOrderId reads order.originChainId as the chain id.
   */
});
