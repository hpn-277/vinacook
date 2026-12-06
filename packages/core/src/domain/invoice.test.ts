import { describe, expect, it } from "vitest";
import { invoice } from "../form";
import { invoiceLabel } from "./invoice";

const ok = { company: "Quán Phở Hai", taxId: "0312345678", address: "12 Trần Hưng Đạo, Phường Bến Thành, TP. Hồ Chí Minh", email: "ketoan@phohai.vn" };
const messages = (raw: unknown) => invoice.safeParse(raw).error?.issues.map((i) => [i.path.join("."), i.message]);

describe("invoice", () => {
  it.each([
    ["0312345678", "0312345678"],
    [" 0312 345 678 ", "0312345678"],
    ["0312345678-001", "0312345678-001"],
    ["0312345678001", "0312345678-001"],
    ["0312 345 678 001", "0312345678-001"],
    ["0312.345.678-001", "0312345678-001"],
  ])("MST %j is stored as %s", (taxId, stored) => {
    expect(invoice.parse({ ...ok, taxId })).toEqual({ ...ok, taxId: stored });
  });

  it.each(["031234567", "03123456789", "0312345678-01", "03123A5678"])("rejects MST %j", (taxId) => {
    expect(messages({ ...ok, taxId })).toEqual([["taxId", "Mã số thuế gồm 10 hoặc 13 số"]]);
  });

  it("keys every missing or bad field so the form can show each under its input", () => {
    expect(messages({ company: " ", taxId: "123", address: "", email: "ketoan@phohai" })).toEqual([
      ["company", "Nhập tên công ty"],
      ["taxId", "Mã số thuế gồm 10 hoặc 13 số"],
      ["address", "Nhập địa chỉ xuất hoá đơn"],
      ["email", "Email không hợp lệ"],
    ]);
  });

  it("no invoice is KHÁCH LẺ", () => {
    expect(invoice.parse(null)).toBeNull();
    expect(invoice.parse(undefined)).toBeNull();
    expect(invoiceLabel(null)).toBe("KHÁCH LẺ");
    expect(invoiceLabel(invoice.parse({ ...ok, taxId: "0312345678001" }))).toBe("Quán Phở Hai · MST 0312345678-001");
  });
});
