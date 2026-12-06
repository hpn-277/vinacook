import { describe, expect, it } from "vitest";
import { bookingFields, carrierName, failureFields, failureText, shippingReport, type ShipmentRow } from "./shipping";

describe("bookingFields", () => {
  it("accepts a listed carrier with fee only, shipper unknown", () => {
    expect(bookingFields.parse({ carrier: "ahamove", fee: "35000" })).toEqual({
      carrier: { kind: "ahamove" },
      fee: 35000,
      shipperName: null,
      shipperPhone: null,
      note: null,
    });
  });

  it("keeps the typed name for Khác and ignores it otherwise", () => {
    expect(bookingFields.parse({ carrier: "other", carrier_other: " Be ", fee: "0" }).carrier).toEqual({ kind: "other", name: "Be" });
    expect(bookingFields.parse({ carrier: "grab", carrier_other: "Be", fee: "1" }).carrier).toEqual({ kind: "grab" });
  });

  it.each([
    [{ carrier: "other", carrier_other: "  ", fee: "1000" }, "carrier_other", "Nhập tên hãng ship"],
    [{ carrier: "grab", fee: "" }, "fee", "Nhập phí ship"],
    [{ carrier: "grab" }, "fee", "Nhập phí ship"],
    [{ carrier: "grab", fee: "-1" }, "fee", "Phí ship không hợp lệ"],
    [{ carrier: "grab", fee: "12.5" }, "fee", "Phí ship không hợp lệ"],
    [{ carrier: "bike", fee: "1000" }, "carrier", "Chọn hãng ship"],
    [{ carrier: "grab", fee: "1000", shipper_phone: "abc" }, "shipper_phone", "SĐT shipper không hợp lệ"],
  ])("refuses %o on %s", (input, field, message) => {
    const result = bookingFields.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ path: [field], message });
  });
});

describe("failureFields", () => {
  it("needs a note only for Khác", () => {
    expect(failureFields.parse({ reason: "customer_refused" })).toEqual({ reason: "customer_refused", note: null });
    expect(failureFields.parse({ reason: "other", note: "Mưa ngập" })).toEqual({ reason: "other", note: "Mưa ngập" });
    expect(failureFields.safeParse({ reason: "other", note: " " }).error?.issues[0]).toMatchObject({ path: ["note"], message: "Nhập lý do giao thất bại" });
    expect(failureFields.safeParse({ reason: "lost" }).success).toBe(false);
  });
});

describe("labels", () => {
  it("names the carrier and the failure as stored on the order", () => {
    expect(carrierName("xanh_sm", null)).toBe("Xanh SM");
    expect(carrierName("other", "Be")).toBe("Be");
    expect(failureText({ reason: "address_not_found", note: null })).toBe("Không tìm được địa chỉ");
    expect(failureText({ reason: "customer_refused", note: "Đi vắng" })).toBe("Khách hàng không nhận đơn: Đi vắng");
    expect(failureText({ reason: "other", note: "Mưa ngập" })).toBe("Mưa ngập");
  });
});

describe("shippingReport", () => {
  const row = (booked_at: string, over: Partial<ShipmentRow> = {}): ShipmentRow => ({ booked_at, carrier: "grab", fee: 30000, status: "booked", fail_reason: null, ...over });

  it("counts each booking on its Vietnam-local day, failed fees included", () => {
    const report = shippingReport([
      row("2026-12-05T16:59:00Z", { fee: 50000, status: "delivered" }), // 23:59 on the 5th
      row("2026-12-05T17:00:00Z", { fee: 40000, status: "failed", fail_reason: "customer_refused", carrier: "ahamove" }), // 00:00 on the 6th
      row("2026-12-06T03:00:00Z", { fee: 25000, carrier: "other" }),
    ]);
    expect(report.days.get("2026-12-05" as never)).toEqual({ count: 1, fee: 50000, booked: 0, delivered: 1, failed: 0 });
    expect(report.days.get("2026-12-06" as never)).toEqual({ count: 2, fee: 65000, booked: 1, delivered: 0, failed: 1 });
    expect(report.total).toEqual({ count: 3, fee: 115000, booked: 1, delivered: 1, failed: 1 });
    expect(report.carriers.ahamove).toMatchObject({ count: 1, fee: 40000, failed: 1 });
    expect(report.carriers.lalamove).toMatchObject({ count: 0, fee: 0 });
    expect(report.failReasons).toEqual({ customer_refused: 1, address_not_found: 0, other: 0 });
  });
});
