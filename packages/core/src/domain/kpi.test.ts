import { describe, expect, it } from "vitest";
import { driverOutput, isFailedDelivery, newCustomerBonusDate, periodDates, reportPeriod, saleKpis } from "./kpi";
import type { IsoDate } from "./time";

const d = (s: string) => s as IsoDate;

describe("reportPeriod", () => {
  it("prefers a valid day, else a valid month, else this month", () => {
    expect(reportPeriod({ date: "2026-12-05", month: "2026-11" }, d("2026-12-06"))).toEqual({ kind: "day", date: "2026-12-05" });
    expect(reportPeriod({ date: "garbage", month: "2026-11" }, d("2026-12-06"))).toEqual({ kind: "month", month: "2026-11" });
    expect(reportPeriod({ month: "2026-13" }, d("2026-12-06"))).toEqual({ kind: "month", month: "2026-12" });
    expect(reportPeriod({ month: ["2026-11"] }, d("2026-12-06"))).toEqual({ kind: "month", month: "2026-12" });
  });

  it("bounds a day and a month, rolling December into January", () => {
    expect(periodDates({ kind: "day", date: d("2026-12-31") })).toEqual({ from: "2026-12-31", to: "2027-01-01" });
    expect(periodDates({ kind: "month", month: "2026-12" })).toEqual({ from: "2026-12-01", to: "2027-01-01" });
    expect(periodDates({ kind: "month", month: "2026-02" })).toEqual({ from: "2026-02-01", to: "2026-03-01" });
  });
});

describe("isFailedDelivery", () => {
  it("counts failed orders and failed-then-cancelled ones, not review rejections or re-sent orders", () => {
    expect(isFailedDelivery({ status: "failed", fail_reason: "Khách vắng" })).toBe(true);
    expect(isFailedDelivery({ status: "cancelled", fail_reason: "Khách vắng" })).toBe(true);
    expect(isFailedDelivery({ status: "cancelled", fail_reason: null })).toBe(false);
    expect(isFailedDelivery({ status: "ready", fail_reason: "Khách vắng" })).toBe(false);
    expect(isFailedDelivery({ status: "delivered", fail_reason: null })).toBe(false);
  });
});

describe("driverOutput", () => {
  it("sums each driver's delivered count, kg and value and counts failures; idle drivers get zeros", () => {
    const rows = driverOutput(
      [{ id: 1 }, { id: 2 }, { id: 3 }],
      [
        { driver_id: 1, total: 320_000, kg: 10 },
        { driver_id: 1, total: 1_450_000, kg: 50 },
        { driver_id: 2, total: 160_000, kg: 5 },
        { driver_id: null, total: 999, kg: 1 },
        { driver_id: 9, total: 999, kg: 1 },
      ],
      [{ driver_id: 2 }, { driver_id: 2 }, { driver_id: null }],
    );
    expect(rows).toEqual([
      { driverId: 1, delivered: 2, kg: 60, revenue: 1_770_000, failed: 0 },
      { driverId: 2, delivered: 1, kg: 5, revenue: 160_000, failed: 2 },
      { driverId: 3, delivered: 0, kg: 0, revenue: 0, failed: 0 },
    ]);
  });
});

describe("saleKpis", () => {
  const sales = [
    { id: 10, commission_pct: 5 },
    { id: 20, commission_pct: 7 },
    { id: 30, commission_pct: null },
  ];

  it("revenue and commission come from delivered orders; order count skips cancelled; new customers by first order in range", () => {
    const rows = saleKpis(sales, {
      delivered: [
        { sale_id: 10, total: 1_000_000 },
        { sale_id: 10, total: 333_333 },
        { sale_id: 20, total: 500_000 },
        { sale_id: null, total: 9_999_999 },
      ],
      produced: [
        { sale_id: 10, status: "delivered", fail_reason: null },
        { sale_id: 10, status: "placed", fail_reason: null },
        { sale_id: 10, status: "cancelled", fail_reason: null },
        { sale_id: 10, status: "cancelled", fail_reason: "Sai địa chỉ" },
        { sale_id: 20, status: "failed", fail_reason: "Khách vắng" },
      ],
      firstOrders: [
        { sale_id: 10, first_order: d("2026-12-01") },
        { sale_id: 10, first_order: d("2026-11-30") },
        { sale_id: 20, first_order: d("2026-12-31") },
        { sale_id: 20, first_order: d("2027-01-01") },
      ],
      bonuses: [
        { sale_id: 10, earned: d("2026-12-01") },
        { sale_id: 10, earned: d("2026-12-31") },
        { sale_id: 10, earned: d("2026-11-30") },
        { sale_id: 20, earned: d("2027-01-01") },
        { sale_id: null, earned: d("2026-12-05") },
      ],
      from: d("2026-12-01"),
      to: d("2027-01-01"),
    });
    expect(rows).toEqual([
      { saleId: 10, revenue: 1_333_333, delivered: 2, orders: 2, failed: 1, newCustomers: 1, bonusCustomers: 2, bonus: 200_000, commissionPct: 5, commission: 66_667 },
      { saleId: 20, revenue: 500_000, delivered: 1, orders: 1, failed: 1, newCustomers: 1, bonusCustomers: 0, bonus: 0, commissionPct: 7, commission: 35_000 },
      { saleId: 30, revenue: 0, delivered: 0, orders: 0, failed: 0, newCustomers: 0, bonusCustomers: 0, bonus: 0, commissionPct: 0, commission: 0 },
    ]);
  });
});

describe("newCustomerBonusDate", () => {
  const order = (o: Partial<Parameters<typeof newCustomerBonusDate>[0][number]>) => ({
    status: "delivered" as const,
    total: 150_000,
    payment_status: "paid" as const,
    delivered_at: "2026-12-10T01:00:00Z",
    paid_at: "2026-12-10T02:00:00Z",
    ...o,
  });

  it("is earned on the local day the first delivered order is both delivered and paid", () => {
    expect(newCustomerBonusDate([order({})])).toBe("2026-12-10");
    expect(newCustomerBonusDate([order({ paid_at: "2026-12-31T18:00:00Z" })])).toBe("2027-01-01");
    expect(newCustomerBonusDate([order({ delivered_at: "2026-12-10T01:00:00Z", paid_at: "2026-12-09T01:00:00Z" })])).toBe("2026-12-10");
  });

  it("needs the first delivered order paid and over 100.000đ", () => {
    expect(newCustomerBonusDate([order({ payment_status: "unpaid", paid_at: null })])).toBeNull();
    expect(newCustomerBonusDate([order({ total: 100_000 })])).toBeNull();
    expect(newCustomerBonusDate([order({ total: 100_001 })])).toBe("2026-12-10");
  });

  it("ignores undelivered orders and never counts a later order once the first delivered one missed", () => {
    expect(newCustomerBonusDate([order({ status: "failed", delivered_at: null }), order({ status: "cancelled", delivered_at: null })])).toBeNull();
    expect(newCustomerBonusDate([order({ status: "failed", delivered_at: null, total: 900_000 }), order({ delivered_at: "2026-12-12T01:00:00Z", paid_at: "2026-12-12T01:00:00Z" })])).toBe("2026-12-12");
    expect(newCustomerBonusDate([order({ total: 50_000, delivered_at: "2026-12-01T01:00:00Z" }), order({ total: 900_000, delivered_at: "2026-12-05T01:00:00Z" })])).toBeNull();
  });
});
