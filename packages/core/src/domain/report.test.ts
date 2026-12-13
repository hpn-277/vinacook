import { describe, expect, it } from "vitest";
import { buildReport, COMPANY_INVOICE, NO_DELIVERY, NO_SALE, OWN_DRIVER, parseReportRange, quickRanges, reportFilename, type ReportOrder, type ReportRange } from "./report";
import type { IsoDate } from "./time";

const d = (s: string) => s as IsoDate;
const DEC: ReportRange = { from: d("2026-12-01"), to: d("2026-12-31"), basis: "delivery" };

const item = (product: string, pack: string, qty: number, kg: number, total: number) => ({ product, pack, qty, kg, pricePerKg: total / kg, total });
const ACME = { company: "Công ty Bếp Việt", taxId: "0312345678", address: "1 Lê Lợi", email: "ketoan@bepviet.vn" };

function order(over: Partial<ReportOrder> & { code: string }): ReportOrder {
  return {
    createdAt: "2026-12-05T03:00:00Z",
    deliveryDate: d("2026-12-05"),
    status: "delivered",
    statusLabel: "Đã giao",
    customer: "Chị Lan",
    phone: "0901234567",
    address: "12 Trần Hưng Đạo, Phường Chợ Quán, TP. Hồ Chí Minh",
    sale: "Nguyễn Văn A",
    creator: "NVKD tạo · Nguyễn Văn A",
    driver: null,
    shipments: [],
    paid: false,
    paidOn: null,
    invoice: null,
    total: 0,
    discountPct: 0,
    shipCharge: 0,
    note: null,
    cancelledBy: null,
    items: [],
    ...over,
  };
}

const orders = [
  order({ code: "A1", total: 320_000, paid: true, paidOn: d("2026-12-06"), driver: "Tài xế 1", items: [item("Bún tươi", "Cây 5 kg", 2, 10, 320_000)] }),
  order({
    code: "A2",
    deliveryDate: d("2026-12-07"),
    total: 870_000,
    invoice: ACME,
    sale: null,
    shipments: [
      { bookedOn: d("2026-12-07"), carrier: "Ahamove", status: "Giao thất bại", fee: 40_000 },
      { bookedOn: d("2026-12-08"), carrier: "Grab", status: "Giao thành công", fee: 55_000 },
    ],
    items: [item("Bún tươi", "Cây 5 kg", 1, 5, 160_000), item("Phở tươi", "Bao 30 kg", 1, 30, 710_000)],
  }),
  order({
    code: "A3",
    status: "cancelled",
    statusLabel: "Đã hủy",
    total: 999_000,
    cancelledBy: "Khách hàng",
    shipments: [{ bookedOn: d("2026-12-05"), carrier: "Lalamove", status: "Giao thất bại", fee: 30_000 }],
    items: [item("Bún tươi", "Cây 5 kg", 9, 45, 999_000)],
  }),
  order({ code: "A4", status: "placed", statusLabel: "Chờ gửi xưởng", total: 100_000, items: [item("Mì trứng", "Kg", 3, 3, 100_000)] }),
];
const purchases = [
  { invoiceDate: d("2026-12-03"), kind: "Hoá đơn đầu vào", party: "Chu Hải", productionDate: d("2026-12-02"), amount: 500_000, note: null },
  { invoiceDate: d("2026-12-04"), kind: "Bảng kê 02", party: "Minh Anh", productionDate: null, amount: null, note: "chờ số tiền" },
];

describe("buildReport", () => {
  const r = buildReport(DEC, orders, purchases);

  it("counts revenue, kg and collection over orders that are not cancelled", () => {
    expect(r.summary).toEqual({
      orders: 3,
      cancelled: 1,
      kg: 48,
      revenue: 1_290_000,
      collected: 320_000,
      uncollected: 970_000,
      shipFees: 125_000,
      purchases: 500_000,
      unpricedPurchases: 1,
      margin: 1_290_000 - 125_000 - 500_000,
    });
    expect(r.orders.map((o) => o.code)).toEqual(["A1", "A3", "A4", "A2"]);
  });

  it("sums each product and pack, leaving cancelled orders out", () => {
    expect(r.byProduct).toEqual([
      { product: "Bún tươi", pack: "Cây 5 kg", qty: 3, kg: 15, revenue: 480_000 },
      { product: "Mì trứng", pack: "Kg", qty: 3, kg: 3, revenue: 100_000 },
      { product: "Phở tươi", pack: "Bao 30 kg", qty: 1, kg: 30, revenue: 710_000 },
    ]);
  });

  it("splits KHÁCH LẺ from company invoices, and groups by sale and by the carrier that took the order last", () => {
    expect(r.byInvoice).toEqual([
      { key: COMPANY_INVOICE, orders: 1, kg: 35, revenue: 870_000 },
      { key: "KHÁCH LẺ", orders: 2, kg: 13, revenue: 420_000 },
    ]);
    expect(r.bySale.map((t) => [t.key, t.orders, t.revenue])).toEqual([
      [NO_SALE, 1, 870_000],
      ["Nguyễn Văn A", 2, 420_000],
    ]);
    expect(r.byMethod.map((t) => [t.key, t.orders, t.revenue])).toEqual([
      ["Grab", 1, 870_000],
      [OWN_DRIVER, 1, 320_000],
      [NO_DELIVERY, 1, 100_000],
    ]);
  });

  it("groups by delivery date, or by the Vietnam day the order was placed", () => {
    const lateNight = order({ code: "N1", createdAt: "2026-11-30T17:30:00Z", deliveryDate: d("2026-12-02"), total: 50_000 });
    const lastOfMonth = order({ code: "N2", createdAt: "2026-12-31T16:59:00Z", deliveryDate: d("2027-01-02"), total: 70_000 });
    const nextMonth = order({ code: "N3", createdAt: "2026-12-31T17:00:00Z", deliveryDate: d("2026-12-31"), total: 90_000 });
    const input = [lateNight, lastOfMonth, nextMonth];

    const byDelivery = buildReport(DEC, input, []);
    expect(byDelivery.byDay.map((t) => [t.key, t.revenue])).toEqual([
      ["2026-12-02", 50_000],
      ["2026-12-31", 90_000],
    ]);

    const byCreated = buildReport({ ...DEC, basis: "created" }, input, []);
    expect(byCreated.byDay.map((t) => [t.key, t.revenue])).toEqual([
      ["2026-12-01", 50_000],
      ["2026-12-31", 70_000],
    ]);
  });
});

describe("parseReportRange", () => {
  const today = d("2026-12-06");

  it("defaults to this whole month by delivery date", () => {
    expect(parseReportRange({}, today)).toEqual({ from: "2026-12-01", to: "2026-12-31", basis: "delivery" });
    expect(parseReportRange({ from: "junk", to: ["2026-12-02"], basis: "x" }, today)).toEqual({ from: "2026-12-01", to: "2026-12-31", basis: "delivery" });
  });

  it("swaps reversed bounds and caps the length at a year", () => {
    expect(parseReportRange({ from: "2026-12-10", to: "2026-12-01", basis: "created" }, today)).toEqual({ from: "2026-12-01", to: "2026-12-10", basis: "created" });
    expect(parseReportRange({ from: "2024-01-01", to: "2026-12-31" }, today)).toEqual({ from: "2024-01-01", to: "2024-12-31", basis: "delivery" });
  });
});

describe("quickRanges", () => {
  it("offers today, Monday to Sunday, this month and last month", () => {
    expect(quickRanges(d("2026-12-06")).map((q) => [q.label, q.from, q.to])).toEqual([
      ["Hôm nay", "2026-12-06", "2026-12-06"],
      ["Tuần này", "2026-11-30", "2026-12-06"],
      ["Tháng này", "2026-12-01", "2026-12-31"],
      ["Tháng trước", "2026-11-01", "2026-11-30"],
    ]);
    expect(quickRanges(d("2027-01-15"))[3]).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
  });
});

it("names the export after its range", () => {
  expect(reportFilename(DEC)).toBe("vinacook-bao-cao-2026-12-01_2026-12-31.xlsx");
});

