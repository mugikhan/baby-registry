import { describe, expect, it } from "vitest";
import { parseQty, stepQty } from "@/lib/qty";

describe("parseQty", () => {
  it.each([
    ["3", 3],
    [" 12 ", 12],
    ["0", 0],
    ["", undefined],
    ["abc", undefined],
    ["2.5", undefined],
    ["-1", undefined],
  ])("reads %j as %j", (raw, expected) => {
    expect(parseQty(raw)).toBe(expected);
  });
});

describe("stepQty", () => {
  it("adds and subtracts one", () => {
    expect(stepQty("3", 1)).toBe(4);
    expect(stepQty("3", -1)).toBe(2);
  });

  it("stops at 1 and 50", () => {
    expect(stepQty("1", -1)).toBe(1);
    expect(stepQty("0", -1)).toBe(1);
    expect(stepQty("50", 1)).toBe(50);
    expect(stepQty("120", 1)).toBe(50);
  });

  it("starts at 1 when the text is not a number", () => {
    expect(stepQty("", 1)).toBe(1);
    expect(stepQty("x", -1)).toBe(1);
  });
});
