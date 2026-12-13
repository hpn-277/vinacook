import { describe, expect, it } from "vitest";
import { afterDiscount, amountDue, chargeNote } from "./money";

describe("chiết khấu and phí ship thu khách", () => {
  it("discounts the goods only, rounded to the đồng, and the customer pays the ship charge on top", () => {
    expect(afterDiscount(1_000_000, 10)).toBe(900_000);
    expect(afterDiscount(333_333, 15)).toBe(283_333);
    expect(afterDiscount(500_000, 0)).toBe(500_000);
    expect(amountDue({ total: afterDiscount(1_000_000, 20), ship_charge: 30_000 })).toBe(830_000);
  });

  it("notes what changed the amount, and nothing when neither applies", () => {
    expect(chargeNote({ discount_pct: 10, ship_charge: 30_000 })).toBe("Đã chiết khấu 10% · gồm ship 30.000đ");
    expect(chargeNote({ discount_pct: 0, ship_charge: 25_000 })).toBe("Gồm ship 25.000đ");
    expect(chargeNote({ discount_pct: 0, ship_charge: 0 })).toBe("");
  });
});
