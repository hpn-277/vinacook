import { unwrap } from "../action";
import { db } from "../db";
import { driverOutput, periodDates, saleKpis, type ReportPeriod } from "../domain/kpi";
import type { IsoDate } from "../domain/time";
import { orderKg } from "../driver-stats";
import { dayRange } from "../period";

/** Start of a local day as a timestamptz bound. */
const at = (date: IsoDate) => dayRange(date).from;

/** Each active driver's delivered orders (by delivery time) and failed deliveries (by departure time) in the period. */
export async function driverOutputReport(period: ReportPeriod) {
  const { from, to } = periodDates(period);
  const [drivers, delivered, failed] = await Promise.all([
    db().from("staff").select("id, name, phone").eq("role", "driver").eq("active", true).order("name").then(unwrap),
    db().from("orders").select("driver_id, total, order_items(qty_kg)").eq("status", "delivered").not("driver_id", "is", null).gte("delivered_at", at(from)).lt("delivered_at", at(to)).then(unwrap),
    db()
      .from("orders")
      .select("driver_id")
      .not("driver_id", "is", null)
      .or("status.eq.failed,and(status.eq.cancelled,fail_reason.not.is.null)")
      .gte("departed_at", at(from))
      .lt("departed_at", at(to))
      .then(unwrap),
  ]);
  const output = driverOutput(drivers, delivered.map((o) => ({ ...o, kg: orderKg(o) })), failed);
  return drivers.map((d, i) => ({ ...d, ...output[i] }));
}

/** Each active sale's KPIs for the month; definitions in domain/kpi.ts SaleKpi. */
export async function saleKpiReport(month: string) {
  const period: ReportPeriod = { kind: "month", month };
  const { from, to } = periodDates(period);
  const [sales, delivered, produced, customers] = await Promise.all([
    db().from("staff").select("id, name, ref_code, commission_pct").eq("role", "sale").eq("active", true).order("ref_code").then(unwrap),
    db().from("orders").select("sale_id, total").eq("status", "delivered").not("sale_id", "is", null).gte("delivered_at", at(from)).lt("delivered_at", at(to)).then(unwrap),
    db().from("orders").select("sale_id, status, fail_reason").not("sale_id", "is", null).gte("production_date", from).lt("production_date", to).then(unwrap),
    db().from("customers").select("sale_id, orders(production_date, status)").not("sale_id", "is", null).then(unwrap),
  ]);
  const firstOrders = customers.flatMap((c) => {
    const first = c.orders.filter((o) => o.status !== "cancelled").map((o) => o.production_date).sort()[0];
    return first ? [{ sale_id: c.sale_id, first_order: first as IsoDate }] : [];
  });
  const kpis = saleKpis(sales, { delivered, produced, firstOrders, from, to });
  return sales.map((s, i) => ({ ...s, ...kpis[i] }));
}
