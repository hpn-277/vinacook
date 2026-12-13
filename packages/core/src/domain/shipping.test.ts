import { describe, expect, it } from "vitest";
import { bookingFields, carrierName, failureFields, failureText } from "./shipping";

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
