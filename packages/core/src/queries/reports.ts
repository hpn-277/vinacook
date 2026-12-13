import { unwrap } from "../action";
import { db } from "../db";
import { driverOutput, newCustomerBonusDate, periodDates, saleKpis, type ReportPeriod } from "../domain/kpi";
import { formatDestination } from "../domain/destination";
import { invoiceFromColumns } from "../domain/invoice";
import { PURCHASE_INVOICE_KIND_LABEL } from "../domain/purchase-invoice";
import { buildReport, type Report, type ReportOrder, type ReportPurchase, type ReportRange } from "../domain/report";
import { carrierName, SHIP_STATUS_LABEL } from "../domain/shipping";
import { ORDER_STATUS_LABEL } from "../domain/status";
import { addDays, localDate, type IsoDate } from "../domain/time";
import { orderKg } from "../driver-stats";
import { dayRange } from "../period";
import { CREATED_BY } from "./order-detail";
import { purchaseInvoicesBetween } from "./purchase-invoices";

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
    db().from("customers").select("sale_id, orders(production_date, status, total, payment_status, delivered_at, paid_at)").not("sale_id", "is", null).then(unwrap),
  ]);
  const firstOrders = customers.flatMap((c) => {
    const first = c.orders.filter((o) => o.status !== "cancelled").map((o) => o.production_date).sort()[0];
    return first ? [{ sale_id: c.sale_id, first_order: first as IsoDate }] : [];
  });
  const bonuses = customers.flatMap((c) => {
    const earned = newCustomerBonusDate(c.orders);
    return earned ? [{ sale_id: c.sale_id, earned }] : [];
  });
  const kpis = saleKpis(sales, { delivered, produced, firstOrders, bonuses, from, to });
  return sales.map((s, i) => ({ ...s, ...kpis[i] }));
}

const ORDER_SELECT = `code, created_at, delivery_date, status, phone, country, region, district, postcode, address, company, note, total, discount_pct, ship_charge, payment_status, paid_at,
  created_by, cancelled_by, invoice_company, invoice_tax_id, invoice_address, invoice_email, customers(name),
  sale:staff!orders_sale_id_fkey(name), driver:staff!orders_driver_id_fkey(name), creator:staff!orders_created_by_staff_id_fkey(name),
  canceller:staff!orders_cancelled_by_staff_id_fkey(name), order_items(pack_name, pack_qty, qty_kg, price_per_kg, line_total, products(name)),
  external_shipments(booked_at, carrier, carrier_other, fee, status)`;

/** PostgREST caps a response at max_rows (1000). */
const PAGE = 1000;

async function ordersInRange(range: ReportRange) {
  const out = [];
  for (let start = 0; ; start += PAGE) {
    const q = db().from("orders").select(ORDER_SELECT);
    const filtered =
      range.basis === "delivery"
        ? q.gte("delivery_date", range.from).lte("delivery_date", range.to)
        : q.gte("created_at", dayRange(range.from).from).lt("created_at", dayRange(range.to).to);
    const page = unwrap(await filtered.order("id").range(start, start + PAGE - 1));
    out.push(...page);
    if (page.length < PAGE) return out;
  }
}

const localDay = (iso: string) => localDate(new Date(iso));

function cancelledBy(o: { status: string; cancelled_by: string | null; canceller: { name: string } | null }): string | null {
  if (o.status !== "cancelled" || !o.cancelled_by) return null;
  return o.cancelled_by === "customer" ? "Khách hàng" : (o.canceller?.name ?? "Nhân viên");
}

/** The Báo cáo page and its Excel export: orders by delivery or order date, their outside-carrier fees, input invoices dated in the range. */
export async function salesReport(range: ReportRange): Promise<Report> {
  const [rows, invoices] = await Promise.all([ordersInRange(range), purchaseInvoicesBetween(range.from, addDays(range.to, 1))]);
  const orders = rows.map(
    (o): ReportOrder => ({
      code: o.code,
      createdAt: o.created_at,
      deliveryDate: o.delivery_date as IsoDate,
      status: o.status,
      statusLabel: ORDER_STATUS_LABEL[o.status],
      customer: o.customers?.name ?? "",
      phone: o.phone,
      address: formatDestination(o),
      sale: o.sale?.name ?? null,
      creator: CREATED_BY[o.created_by] + (o.creator ? ` · ${o.creator.name}` : ""),
      driver: o.driver?.name ?? null,
      shipments: o.external_shipments
        .toSorted((a, b) => a.booked_at.localeCompare(b.booked_at))
        .map((s) => ({ bookedOn: localDay(s.booked_at), carrier: carrierName(s.carrier, s.carrier_other), status: SHIP_STATUS_LABEL[s.status], fee: s.fee })),
      paid: o.payment_status === "paid",
      paidOn: o.paid_at ? localDay(o.paid_at) : null,
      invoice: invoiceFromColumns({ company: o.invoice_company, taxId: o.invoice_tax_id, address: o.invoice_address, email: o.invoice_email }),
      total: o.total,
      discountPct: o.discount_pct,
      shipCharge: o.ship_charge,
      note: o.note,
      cancelledBy: cancelledBy(o),
      items: o.order_items.map((i) => ({ product: i.products?.name ?? "?", pack: i.pack_name, qty: i.pack_qty, kg: Number(i.qty_kg), pricePerKg: i.price_per_kg, total: i.line_total })),
    }),
  );
  const purchases = invoices.map(
    (i): ReportPurchase => ({
      invoiceDate: i.invoiceDate as IsoDate,
      kind: PURCHASE_INVOICE_KIND_LABEL[i.kind],
      party: [i.factoryName, i.supplierName].filter(Boolean).join(" · "),
      productionDate: i.productionDate as IsoDate | null,
      amount: i.amount,
      note: i.note,
    }),
  );
  return buildReport(range, orders, purchases);
}
