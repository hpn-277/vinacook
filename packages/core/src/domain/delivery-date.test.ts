import { describe, expect, it } from "vitest";
import { defaultDeliveryHint, deliveryWindow, productionDateFor, resolveDeliveryDate } from "./delivery-date";
import type { IsoDate } from "./time";

const at = (iso: string) => new Date(iso);
const d = (s: string) => s as IsoDate;

describe("deliveryWindow (Asia/Ho_Chi_Minh, cutoff 17:00)", () => {
  it("before the cutoff the default is tomorrow morning", () => {
    expect(deliveryWindow(at("2026-12-14T09:59:00Z"), "17:00")).toEqual({ min: "2026-12-15", max: "2027-01-14" });
  });

  it("from the cutoff on the default is the day after tomorrow", () => {
    expect(deliveryWindow(at("2026-12-14T10:00:00Z"), "17:00:00").min).toBe("2026-12-16");
  });

  it("uses the Vietnam date, not the UTC date", () => {
    // 2026-12-14 23:30 UTC is 06:30 on the 15th in Vietnam.
    expect(deliveryWindow(at("2026-12-14T23:30:00Z"), "17:00").min).toBe("2026-12-16");
  });
});

describe("resolveDeliveryDate", () => {
  const window = deliveryWindow(at("2026-12-14T03:00:00Z"), "17:00");

  it("blank takes the default and lets the day roll forward", () => {
    expect(resolveDeliveryDate("", window)).toEqual({ ok: true, delivery: "2026-12-15", chosen: false });
    expect(resolveDeliveryDate(null, window)).toEqual({ ok: true, delivery: "2026-12-15", chosen: false });
  });

  it("accepts the default date and the last day of the window as chosen", () => {
    expect(resolveDeliveryDate("2026-12-15", window)).toEqual({ ok: true, delivery: "2026-12-15", chosen: true });
    expect(resolveDeliveryDate("2027-01-14", window)).toEqual({ ok: true, delivery: "2027-01-14", chosen: true });
  });

  it("rejects today and past dates", () => {
    expect(resolveDeliveryDate("2026-12-14", window)).toEqual({ ok: false, message: "Ngày giao sớm nhất là 15/12/2026" });
    expect(resolveDeliveryDate("2026-11-01", window).ok).toBe(false);
  });

  it("rejects more than 30 days past the default", () => {
    expect(resolveDeliveryDate("2027-01-15", window)).toEqual({ ok: false, message: "Chỉ đặt trước tối đa 30 ngày (đến 14/01/2027)" });
  });

  it("rejects malformed dates", () => {
    expect(resolveDeliveryDate("15/12/2026", window)).toEqual({ ok: false, message: "Ngày giao không hợp lệ" });
  });
});

describe("productionDateFor", () => {
  it("is the day before delivery, across month and year ends", () => {
    expect(productionDateFor(d("2026-12-15"))).toBe("2026-12-14");
    expect(productionDateFor(d("2027-01-01"))).toBe("2026-12-31");
  });
});

describe("defaultDeliveryHint", () => {
  it("says tomorrow before the cutoff and names the date after it", () => {
    expect(defaultDeliveryHint(deliveryWindow(at("2026-12-14T03:00:00Z"), "17:00"), d("2026-12-14"))).toBe("Không chọn: giao sáng ngày mai");
    expect(defaultDeliveryHint(deliveryWindow(at("2026-12-14T11:00:00Z"), "17:00"), d("2026-12-14"))).toBe("Không chọn: giao sáng 16/12/2026");
  });
});
