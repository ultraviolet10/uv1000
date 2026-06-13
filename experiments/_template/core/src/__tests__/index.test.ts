import { describe, expect, it } from "vitest";
import { greet } from "../index.js";

describe("greet", () => {
  it("builds a greeting message", () => {
    expect(greet("world")).toEqual({ message: "hello, world" });
  });
});
