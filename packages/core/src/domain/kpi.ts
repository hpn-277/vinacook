import { addDays, localDate, parseIsoDate, type IsoDate } from "./time";
import type { OrderStatus } from "./status";

/** A report covers one local day or one month; `?date=YYYY-MM-DD` wins over `?month=YYYY-MM`, default this month. */
export type ReportPeriod = { kind: "day"; date: IsoDate } | { kind: "month"; month: string };

export function reportPeriod(params: { date?: unknown; month?: unknown }, today: IsoDate): ReportPeriod {
  const date = typeof params.date === "string" ? parseIsoDate(params.date) : null;
  if (date) return { kind: "day", date };
  const month = typeof params.month === "string" ? parseIsoDate(`${params.month}-01`)?.slice(0, 7) : undefined;
  return { kind: "month", month: month ?? today.slice(0, 7) };
}

/** The first day of the period and the first day after it. */
export function periodDates(p: ReportPeriod): { from: IsoDate; to: IsoDate } {
  if (p.kind === "day") return { from: p.date, to: addDays(p.date, 1) };
  const [y, m] = p.month.split("-").map(Number);
  const to = (m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`) as IsoDate;
  return { from: `${p.month}-01` as IsoDate, to };
}

/**
 * A delivery that did not happen: still "Giao thất bại", or cancelled after failing. Once the admin sends a failed order
 * out again ("Giao lại") it is no longer counted, because it is not a failure any more.
 */
export const isFailedDelivery = (o: { status: OrderStatus; fail_reason: string | null }) =>
  o.status === "failed" || (o.status === "cancelled" && o.fail_reason !== null);

export const NEW_CUSTOMER_BONUS = 100_000;
/** The first order must be worth more than this. */
export const NEW_CUSTOMER_BONUS_MIN_TOTAL = 100_000;

type BonusOrder = { status: OrderStatus; total: number; payment_status: "paid" | "unpaid"; delivered_at: string | null; paid_at: string | null };

/**
 * A sale earns NEW_CUSTOMER_BONUS for a customer whose first delivered order is paid and worth more than 100.000đ. It is
 * earned on the local day that order became both delivered and paid, so a month's bonus does not change once both happened.
 * Null when the customer never had such an order. A first delivered order of 100.000đ or less earns nothing, ever.
 */
export function newCustomerBonusDate(orders: readonly BonusOrder[]): IsoDate | null {
  const first = orders.filter((o) => o.status === "delivered" && o.delivered_at).sort((a, b) => Date.parse(a.delivered_at!) - Date.parse(b.delivered_at!))[0];
  if (!first || first.payment_status !== "paid" || !first.paid_at || first.total <= NEW_CUSTOMER_BONUS_MIN_TOTAL) return null;
  return localDate(new Date(Math.max(Date.parse(first.delivered_at!), Date.parse(first.paid_at))));
}

export type DriverOutput = { driverId: number; delivered: number; kg: number; revenue: number; failed: number };

/** Per driver, in the order given: `delivered` orders (count, kg, value) and `failed` ones, every driver listed even with nothing. */
export function driverOutput(
  drivers: readonly { id: number }[],
  delivered: readonly { driver_id: number | null; total: number; kg: number }[],
  failed: readonly { driver_id: number | null }[],
): DriverOutput[] {
  const rows = new Map(drivers.map((d) => [d.id, { driverId: d.id, delivered: 0, kg: 0, revenue: 0, failed: 0 }]));
  for (const o of delivered) {
    const r = o.driver_id === null ? undefined : rows.get(o.driver_id);
    if (!r) continue;
    r.delivered += 1;
    r.kg += o.kg;
    r.revenue += o.total;
  }
  for (const o of failed) {
    const r = o.driver_id === null ? undefined : rows.get(o.driver_id);
    if (r) r.failed += 1;
  }
  return [...rows.values()];
}

export type SaleKpi = {
  saleId: number;
  /** Value of orders delivered in the period (delivered_at), the commission base. */
  revenue: number;
  delivered: number;
  /** Orders credited to the sale with a production date in the period, cancelled ones excluded. */
  orders: number;
  /** Of those, failed deliveries (see isFailedDelivery). */
  failed: number;
  /** The sale's customers whose first non-cancelled order falls in the period, as on /sale/month. */
  newCustomers: number;
  /** Customers whose newCustomerBonusDate falls in the period, and NEW_CUSTOMER_BONUS for each. */
  bonusCustomers: number;
  bonus: number;
  commissionPct: number;
  commission: number;
};

const commissionOf = (revenue: number, pct: number) => Math.round((revenue * pct) / 100);

/** One row per sale, in the order given. */
export function saleKpis(
  sales: readonly { id: number; commission_pct: number | null }[],
  input: {
    delivered: readonly { sale_id: number | null; total: number }[];
    produced: readonly { sale_id: number | null; status: OrderStatus; fail_reason: string | null }[];
    firstOrders: readonly { sale_id: number | null; first_order: IsoDate }[];
    bonuses: readonly { sale_id: number | null; earned: IsoDate }[];
    from: IsoDate;
    to: IsoDate;
  },
): SaleKpi[] {
  const rows = new Map(
    sales.map((s) => {
      const pct = Number(s.commission_pct ?? 0);
      return [s.id, { saleId: s.id, revenue: 0, delivered: 0, orders: 0, failed: 0, newCustomers: 0, bonusCustomers: 0, bonus: 0, commissionPct: pct, commission: 0 }];
    }),
  );
  const of = (saleId: number | null) => (saleId === null ? undefined : rows.get(saleId));
  for (const o of input.delivered) {
    const r = of(o.sale_id);
    if (!r) continue;
    r.revenue += o.total;
    r.delivered += 1;
  }
  for (const o of input.produced) {
    const r = of(o.sale_id);
    if (!r) continue;
    if (o.status !== "cancelled") r.orders += 1;
    if (isFailedDelivery(o)) r.failed += 1;
  }
  for (const c of input.firstOrders) {
    const r = of(c.sale_id);
    if (r && c.first_order >= input.from && c.first_order < input.to) r.newCustomers += 1;
  }
  for (const b of input.bonuses) {
    const r = of(b.sale_id);
    if (r && b.earned >= input.from && b.earned < input.to) r.bonusCustomers += 1;
  }
  for (const r of rows.values()) {
    r.commission = commissionOf(r.revenue, r.commissionPct);
    r.bonus = r.bonusCustomers * NEW_CUSTOMER_BONUS;
  }
  return [...rows.values()];
}
