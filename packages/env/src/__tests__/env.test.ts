import { describe, expect, it } from "vitest";
import { z } from "zod";
import { boolFromEnv, csvFromEnv, floatFromEnv, intFromEnv } from "../index.js";

describe("intFromEnv", () => {
  it("uses the string default when the var is absent", () => {
    expect(intFromEnv("3000").parse(undefined)).toBe(3000);
  });

  it("coerces a provided value", () => {
    expect(intFromEnv("3000").parse("8080")).toBe(8080);
  });

  it("rejects non-integers", () => {
    expect(() => intFromEnv("3000").parse("not-a-port")).toThrow(z.ZodError);
    expect(() => intFromEnv("3000").parse("3.5")).toThrow(z.ZodError);
  });
});

describe("floatFromEnv", () => {
  it("coerces with a default", () => {
    expect(floatFromEnv("0.5").parse(undefined)).toBe(0.5);
    expect(floatFromEnv("0.5").parse("0.75")).toBe(0.75);
  });
});

describe("boolFromEnv", () => {
  it("accepts true/false/1/0", () => {
    expect(boolFromEnv("false").parse(undefined)).toBe(false);
    expect(boolFromEnv("false").parse("true")).toBe(true);
    expect(boolFromEnv("false").parse("1")).toBe(true);
    expect(boolFromEnv("true").parse("0")).toBe(false);
  });

  it("rejects anything else", () => {
    expect(() => boolFromEnv("false").parse("yep")).toThrow(z.ZodError);
  });
});

describe("csvFromEnv", () => {
  it("splits, trims, and drops empties", () => {
    expect(csvFromEnv("").parse("a.com, b.com ,,c.com")).toEqual(["a.com", "b.com", "c.com"]);
    expect(csvFromEnv("").parse(undefined)).toEqual([]);
  });
});
