import { describe, it, expect } from "vitest";
import {
  formatTokenAmount,
  parseTokenAmount,
  toAddress,
  toChainId,
  type ChainId,
} from "../index.js";

const needsChainId = (_c: ChainId) => {};

// @ts-expect-error raw number must not satisfy the ChainId brand
needsChainId(8453);

needsChainId(toChainId("8453")); // no error: constructor output IS a ChainId

describe("token units", () => {
  it("round-trips human <-> smallest units", () => {
    // parseTokenAmount("1.5", 6): assert .raw === 1500000n and .decimals === 6
    expect(parseTokenAmount("1.5", 6)).toEqual({ raw: 1500000n, decimals: 6 });
    expect(formatTokenAmount({ raw: 1500000n, decimals: 6 })).toEqual("1.5");
    // formatTokenAmount(that): assert it equals "1.5"
  });
});

describe("smart constructors reject bad input", () => {
  it("toAddress throws on non-40-hex", () => {
    expect(() => toAddress("0xabc")).toThrow();
  });
  it("toChainId throws on floats / non-positives", () => {
    /* "3.5", "-1", "abc" */
    expect(() => toChainId("3.5")).toThrow();
    expect(() => toChainId("-1")).toThrow();
    expect(() => toChainId("abc")).toThrow();
  });
});
