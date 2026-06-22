import { describe, expect, it } from "vitest";
import { VERSION } from "../index.js";

describe("@exp-lifi-checkout/core", () => {
  it("exposes a version marker", () => {
    expect(VERSION).toBe("0.0.0");
  });
});
