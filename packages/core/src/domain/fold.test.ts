import { describe, expect, it } from "vitest";
import { fold, matches } from "./fold";

describe("fold / matches", () => {
  it("drops Vietnamese marks and đ", () => {
    expect(fold("Phường Đông Hưng Thuận")).toBe("phuong dong hung thuan");
  });
  it.each([
    ["ben thanh", true],
    ["Bến Thành", true],
    ["thanh ben", true],
    ["q1", false],
    ["", true],
  ])("%j in 'Phường Bến Thành Quận 1' -> %s", (q, hit) => {
    expect(matches("Phường Bến Thành Quận 1", q)).toBe(hit);
  });
});
