import { describe, expect, it } from "vitest";
import { healthLabel } from "../health";

describe("healthLabel", () => {
  it("shows a pending label while checking", () => {
    expect(healthLabel(null)).toBe("checking…");
  });

  it("shows up when the api is ok", () => {
    expect(healthLabel("ok")).toBe("API is up");
  });

  it("surfaces any other status verbatim", () => {
    expect(healthLabel("degraded")).toBe("API reported: degraded");
  });
});
