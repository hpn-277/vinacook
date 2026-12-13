import { describe, expect, it } from "vitest";
import { invoice } from "../form";
import { invoiceLabel } from "./invoice";

const ok = { company: "Quán Phở Hai", taxId: "0312345678", address: "12 Trần Hưng Đạo, Phường Bến Thành, TP. Hồ Chí Minh", email: "ketoan@phohai.vn" };
const messages = (raw: unknown) => invoice.safeParse(raw).error?.issues.map((i) => [i.path.join("."), i.message]);

describe("invoice", () => {
  it.each(["0312345678", "0312345678-001", "079123456789", "MST 123"])("accepts MST %j as typed", (taxId) => {
    expect(invoice.parse({ ...ok, taxId })).toEqual({ ...ok, taxId });
  });

  it("keys every missing or bad field so the form can show each under its input", () => {
    expect(messages({ company: " ", taxId: " ", address: "", email: "ketoan@phohai" })).toEqual([
      ["company", "Nhập tên công ty"],
      ["taxId", "Nhập mã số thuế"],
      ["address", "Nhập địa chỉ xuất hoá đơn"],
      ["email", "Email không hợp lệ"],
    ]);
  });

  it("no invoice is KHÁCH LẺ", () => {
    expect(invoice.parse(null)).toBeNull();
    expect(invoice.parse(undefined)).toBeNull();
    expect(invoiceLabel(null)).toBe("KHÁCH LẺ");
    expect(invoiceLabel(invoice.parse({ ...ok, taxId: "0312345678-001" }))).toBe("Quán Phở Hai · MST 0312345678-001");
  });
});
