import { WALK_IN, type InvoiceInfo } from "./invoice";
import { periodDates } from "./kpi";
import type { OrderStatus } from "./status";
import { addDays, localDate, monthStart, parseIsoDate, type IsoDate } from "./time";

/** Which date puts an order in the report: its delivery date, or the local (VN) day it was placed. */
export type ReportBasis = "delivery" | "created";
export const REPORT_BASIS_LABEL: Record<ReportBasis, string> = { delivery: "Ngày giao", created: "Ngày đặt" };

/** Local days `from` to `to`, both included. */
export type ReportRange = { from: IsoDate; to: IsoDate; basis: ReportBasis };

/** Longer ranges are cut to this many days, so one request cannot pull years of orders. */
export const MAX_REPORT_DAYS = 366;

const monthEnd = (date: IsoDate) => addDays(periodDates({ kind: "month", month: date.slice(0, 7) }).to, -1);
const one = (v: unknown) => (typeof v === "string" ? v : undefined);

/** The range from the URL (`from`, `to`, `basis`); default this month by delivery date. Reversed bounds are swapped. */
export function parseReportRange(params: Record<string, unknown>, today: IsoDate): ReportRange {
  let from = parseIsoDate(one(params.from)) ?? monthStart(today);
  let to = parseIsoDate(one(params.to)) ?? monthEnd(today);
  if (from > to) [from, to] = [to, from];
  if (to > addDays(from, MAX_REPORT_DAYS - 1)) to = addDays(from, MAX_REPORT_DAYS - 1);
  return { from, to, basis: one(params.basis) === "created" ? "created" : "delivery" };
}

/** Hôm nay, tuần này (Monday to Sunday), tháng này, tháng trước. */
export function quickRanges(today: IsoDate): { label: string; from: IsoDate; to: IsoDate }[] {
  const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const lastMonth = addDays(monthStart(today), -1);
  return [
    { label: "Hôm nay", from: today, to: today },
    { label: "Tuần này", from: monday, to: addDays(monday, 6) },
    { label: "Tháng này", from: monthStart(today), to: monthEnd(today) },
    { label: "Tháng trước", from: monthStart(lastMonth), to: lastMonth },
  ];
}

export type ReportItem = { product: string; pack: string; qty: number; kg: number; pricePerKg: number; total: number };

/** One outside-carrier booking; a failed one still cost its fee. */
export type ReportShipment = { bookedOn: IsoDate; carrier: string; status: string; fee: number };

/** An order as the report sees it: names resolved, dates local, invoice parsed. Built once by the query, read by the page and the workbook. */
export type ReportOrder = {
  code: string;
  /** timestamptz; the order date is its local (VN) day, see orderedOn. */
  createdAt: string;
  deliveryDate: IsoDate;
  status: OrderStatus;
  statusLabel: string;
  customer: string;
  phone: string;
  address: string;
  sale: string | null;
  creator: string;
  driver: string | null;
  /** Oldest first. */
  shipments: readonly ReportShipment[];
  paid: boolean;
  paidOn: IsoDate | null;
  invoice: InvoiceInfo | null;
  /** Goods after chiết khấu: the revenue figure. */
  total: number;
  discountPct: number;
  /** Phí ship thu khách, paid on top of total; not revenue. */
  shipCharge: number;
  note: string | null;
  /** Who cancelled it, for cancelled orders. */
  cancelledBy: string | null;
  items: readonly ReportItem[];
};

export type ReportPurchase = { invoiceDate: IsoDate; kind: string; party: string; productionDate: IsoDate | null; amount: number | null; note: string | null };

export const OWN_DRIVER = "Tài xế công ty";
export const NO_DELIVERY = "Chưa giao";
export const NO_SALE = "Không có NVKD";
export const COMPANY_INVOICE = "Xuất hoá đơn công ty";

/** The latest outside carrier if the order was ever booked with one, else the company's driver, else not yet sent. */
export function deliveryMethod(o: Pick<ReportOrder, "driver" | "shipments">): string {
  const last = o.shipments.at(-1);
  if (last) return last.carrier;
  return o.driver ? OWN_DRIVER : NO_DELIVERY;
}

export const shipFee = (o: Pick<ReportOrder, "shipments">) => o.shipments.reduce((s, x) => s + x.fee, 0);
export const orderKg = (o: Pick<ReportOrder, "items">) => o.items.reduce((s, i) => s + i.kg, 0);
export const orderedOn = (o: Pick<ReportOrder, "createdAt">) => localDate(new Date(o.createdAt));
export const reportDate = (o: Pick<ReportOrder, "createdAt" | "deliveryDate">, basis: ReportBasis) => (basis === "delivery" ? o.deliveryDate : orderedOn(o));

export const reportFilename = (r: Pick<ReportRange, "from" | "to">) => `vinacook-bao-cao-${r.from}_${r.to}.xlsx`;

export type Tally = { key: string; orders: number; kg: number; revenue: number };
export type ProductTally = { product: string; pack: string; qty: number; kg: number; revenue: number };

export type ReportSummary = {
  /** Not cancelled. */
  orders: number;
  cancelled: number;
  kg: number;
  /** Sum of the totals of orders not cancelled. */
  revenue: number;
  collected: number;
  uncollected: number;
  /** Every outside-carrier booking of the report's orders, cancelled ones included: the fee was paid either way. */
  shipFees: number;
  purchases: number;
  /** Input invoices without an amount, missing from `purchases`. */
  unpricedPurchases: number;
  /** revenue − shipFees − purchases: an estimate, since input invoices are dated by invoice, not matched to these orders. */
  margin: number;
};

export type Report = {
  range: ReportRange;
  /** Every order in the range, cancelled included, by report date then code. */
  orders: readonly ReportOrder[];
  purchases: readonly ReportPurchase[];
  summary: ReportSummary;
  byProduct: ProductTally[];
  /** By report date, ascending. */
  byDay: Tally[];
  bySale: Tally[];
  byMethod: Tally[];
  /** KHÁCH LẺ vs company invoices. */
  byInvoice: Tally[];
};

function tally(orders: readonly ReportOrder[], keyOf: (o: ReportOrder) => string): Tally[] {
  const rows = new Map<string, Tally>();
  for (const o of orders) {
    const key = keyOf(o);
    const t = rows.get(key) ?? rows.set(key, { key, orders: 0, kg: 0, revenue: 0 }).get(key)!;
    t.orders += 1;
    t.kg += orderKg(o);
    t.revenue += o.total;
  }
  return [...rows.values()];
}

const byRevenue = <T extends { revenue: number }>(rows: T[]) => rows.sort((a, b) => b.revenue - a.revenue);

/**
 * Everything the Báo cáo page and the Excel export show, computed once. Orders whose report date is outside the range are
 * dropped; cancelled ones are listed but count in no total.
 */
export function buildReport(range: ReportRange, orders: readonly ReportOrder[], purchases: readonly ReportPurchase[]): Report {
  const inRange = (o: ReportOrder) => reportDate(o, range.basis) >= range.from && reportDate(o, range.basis) <= range.to;
  const sorted = orders.filter(inRange).sort((a, b) => reportDate(a, range.basis).localeCompare(reportDate(b, range.basis)) || a.code.localeCompare(b.code));
  const live = sorted.filter((o) => o.status !== "cancelled");

  const products = new Map<string, ProductTally>();
  for (const i of live.flatMap((o) => o.items)) {
    const key = `${i.product}\u0000${i.pack}`;
    const p = products.get(key) ?? products.set(key, { product: i.product, pack: i.pack, qty: 0, kg: 0, revenue: 0 }).get(key)!;
    p.qty += i.qty;
    p.kg += i.kg;
    p.revenue += i.total;
  }

  const sum = (rows: readonly ReportOrder[], f: (o: ReportOrder) => number) => rows.reduce((s, o) => s + f(o), 0);
  const revenue = sum(live, (o) => o.total);
  const collected = sum(
    live.filter((o) => o.paid),
    (o) => o.total,
  );
  const shipFees = sum(sorted, shipFee);
  const purchaseTotal = purchases.reduce((s, p) => s + (p.amount ?? 0), 0);

  return {
    range,
    orders: sorted,
    purchases,
    summary: {
      orders: live.length,
      cancelled: sorted.length - live.length,
      kg: sum(live, orderKg),
      revenue,
      collected,
      uncollected: revenue - collected,
      shipFees,
      purchases: purchaseTotal,
      unpricedPurchases: purchases.filter((p) => p.amount == null).length,
      margin: revenue - shipFees - purchaseTotal,
    },
    byProduct: [...products.values()].sort((a, b) => a.product.localeCompare(b.product, "vi") || a.pack.localeCompare(b.pack, "vi")),
    byDay: tally(live, (o) => reportDate(o, range.basis)).sort((a, b) => a.key.localeCompare(b.key)),
    bySale: byRevenue(tally(live, (o) => o.sale ?? NO_SALE)),
    byMethod: byRevenue(tally(live, deliveryMethod)),
    byInvoice: byRevenue(tally(live, (o) => (o.invoice ? COMPANY_INVOICE : WALK_IN))),
  };
}
