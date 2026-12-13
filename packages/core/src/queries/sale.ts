import { unwrap } from "../action";
import { db } from "../db";
import { formatDestination, HCMC, type Country, type Destination } from "../domain/destination";
import { invoiceFromColumns } from "../domain/invoice";
import { NEW_CUSTOMER_BONUS, newCustomerBonusDate, periodDates } from "../domain/kpi";
import { localDate, parseIsoDate, type IsoDate } from "../domain/time";
import { deliveryOptions, loadCatalog } from "../orders";
import { monthRange, today } from "../period";

/** `?month=YYYY-MM`, falling back to the current month. */
export const monthParam = (raw: unknown): string => (typeof raw === "string" && parseIsoDate(`${raw}-01`)?.slice(0, 7)) || today().slice(0, 7);

const SALE_ORDER_SELECT =
  "id, code, production_date, delivery_date, status, ship_carrier, total, discount_pct, ship_charge, payment_status, departed_at, phone, country, region, district, postcode, address, company, note, created_at, customers(name, phone), driver:staff!orders_driver_id_fkey(name, phone), order_items(id, pack_name, pack_qty, qty_kg, products(name))";

/** The sale's orders for one production day (default today), every status, newest first. */
export async function saleDayOrders(saleId: number, date: string = today()) {
  return unwrap(
    await db()
      .from("orders")
      .select(SALE_ORDER_SELECT)
      .eq("sale_id", saleId)
      .eq("production_date", date)
      .order("created_at", { ascending: false })
      .order("id", { referencedTable: "order_items" }),
  );
}

/** The sale's orders with a production date in the month, every status, newest production day first. */
export async function saleMonthOrders(saleId: number, month: string) {
  const from = `${month}-01` as IsoDate;
  const { to } = periodDates({ kind: "month", month });
  return unwrap(
    await db()
      .from("orders")
      .select(SALE_ORDER_SELECT)
      .eq("sale_id", saleId)
      .gte("production_date", from)
      .lt("production_date", to)
      .order("production_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { referencedTable: "order_items" }),
  );
}

/** The sale's customers' orders still waiting for the sale to check them, any day. */
export async function saleToReview(saleId: number) {
  return unwrap(
    await db()
      .from("orders")
      .select(SALE_ORDER_SELECT)
      .eq("sale_id", saleId)
      .eq("status", "pending_review")
      .order("created_at")
      .order("id", { referencedTable: "order_items" }),
  );
}

export type SaleOrder = Awaited<ReturnType<typeof saleDayOrders>>[number];

/** A salesperson's month: delivered orders by delivery day, commission, and their customers. Shared by the manager and the sale. */
export async function saleMonthReport(sale: { id: number; commission_pct: number | null }, month: string) {
  const pct = Number(sale.commission_pct ?? 0);
  const { from, to } = monthRange(`${month}-01` as IsoDate);
  const cut = (vnd: number) => Math.round((vnd * pct) / 100);

  const [delivered, customers] = await Promise.all([
    db()
      .from("orders")
      .select("code, total, delivered_at, production_date, customer_id, customers(name, phone)")
      .eq("sale_id", sale.id)
      .eq("status", "delivered")
      .gte("delivered_at", from)
      .lt("delivered_at", to)
      .order("delivered_at", { ascending: false })
      .then(unwrap),
    db()
      .from("customers")
      .select("id, name, phone, default_district, orders(code, status, total, production_date, delivered_at, payment_status, paid_at)")
      .eq("sale_id", sale.id)
      .order("name")
      .then(unwrap),
  ]);

  const sales = delivered.reduce((s, o) => s + o.total, 0);
  const days = new Map<string, { date: string; sales: number; commission: number; orders: { code: string; customer: string | null; total: number; commission: number }[] }>();
  for (const o of delivered) {
    const date = localDate(new Date(o.delivered_at!));
    const day = days.get(date) ?? { date, sales: 0, commission: 0, orders: [] };
    day.sales += o.total;
    day.orders.push({ code: o.code, customer: o.customers?.name ?? null, total: o.total, commission: cut(o.total) });
    days.set(date, day);
  }
  for (const day of days.values()) day.commission = cut(day.sales);

  const customerRows = customers
    .map((c) => {
      const live = c.orders.filter((o) => o.status !== "cancelled");
      const monthDelivered = c.orders.filter((o) => o.status === "delivered" && o.delivered_at! >= from && o.delivered_at! < to);
      const dates = live.map((o) => o.production_date).sort();
      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        district: c.default_district,
        monthOrders: monthDelivered.length,
        monthSales: monthDelivered.reduce((s, o) => s + o.total, 0),
        lifetimeOrders: live.length,
        last: dates.at(-1) ?? null,
        isNew: dates[0]?.startsWith(month) ?? false,
        bonus: newCustomerBonusDate(c.orders)?.startsWith(month) ?? false,
      };
    })
    .sort((a, b) => b.monthSales - a.monthSales || a.name.localeCompare(b.name, "vi"));

  return {
    month,
    pct,
    orders: delivered.length,
    sales,
    commission: cut(sales),
    days: [...days.values()],
    customers: customerRows,
    newCustomers: customerRows.filter((c) => c.isNew).length,
    bonusCustomers: customerRows.filter((c) => c.bonus).length,
    bonus: customerRows.filter((c) => c.bonus).length * NEW_CUSTOMER_BONUS,
  };
}

export type SaleMonth = Awaited<ReturnType<typeof saleMonthReport>>;

/** "Khách hàng của tôi": newest first, with live (not cancelled) order count and value. */
export async function saleCustomers(saleId: number) {
  const rows = unwrap(
    await db()
      .from("customers")
      .select("id, name, phone, default_address, default_district, default_country, default_region, default_postcode, company, orders(total, status)")
      .eq("sale_id", saleId)
      .order("created_at", { ascending: false }),
  );
  return rows.map(({ orders, default_address, default_district, default_country, default_region, default_postcode, company, ...c }) => {
    const live = orders.filter((o) => o.status !== "cancelled");
    const address = default_address
      ? formatDestination({
          country: default_country ?? "VN",
          region: default_region ?? HCMC,
          district: default_district ?? "",
          postcode: default_postcode,
          address: default_address,
          company,
        })
      : null;
    return { ...c, address, orders: live.length, total: live.reduce((s, o) => s + o.total, 0) };
  });
}

export const normalizePhone = (raw: unknown) => (typeof raw === "string" ? raw.replace(/[\s.()-]/g, "").replace(/^\+(61|84)/, "0") : "");

/** A phone's existing customer, and whether it is credited to a sale other than `meId`. */
export async function customerLookup(phone: string, meId: number) {
  if (!phone) return null;
  const { data } = await db().from("customers").select("name, phone, default_address, default_district, default_country, default_region, default_postcode, company, default_invoice_company, default_invoice_tax_id, default_invoice_address, default_invoice_email, discount_pct, sale_id, staff(name)").eq("phone", phone).maybeSingle();
  if (!data) return { found: null, ownedByOther: false, ownerName: null };
  return {
    found: {
      name: data.name,
      phone: data.phone,
      destination: {
        country: (data.default_country ?? "VN") as Country,
        region: data.default_region ?? HCMC,
        district: data.default_district ?? "",
        postcode: data.default_postcode,
        address: data.default_address ?? "",
        company: data.company,
      } satisfies Destination,
      invoice: invoiceFromColumns({
        company: data.default_invoice_company,
        taxId: data.default_invoice_tax_id,
        address: data.default_invoice_address,
        email: data.default_invoice_email,
      }),
      /** Chiết khấu % the office set for this customer; their new orders get it. */
      discountPct: data.discount_pct,
    },
    ownedByOther: data.sale_id != null && data.sale_id !== meId,
    ownerName: data.staff?.name ?? null,
  };
}

export type CustomerLookup = Awaited<ReturnType<typeof customerLookup>>;

/** What the staff order form needs: the catalog on sale. */
export async function orderForm() {
  const [catalog, delivery] = await Promise.all([loadCatalog(), deliveryOptions()]);
  return { catalog, delivery };
}

export type SaleDay = { day: string; orders: number; cancelled: number; kg: number; revenue: number; unpaid: number };

/** The sale's orders per production day of `month` (YYYY-MM), newest day first; cancelled orders are counted apart. */
export async function saleMonthDays(saleId: number, month: string): Promise<SaleDay[]> {
  const { from, to } = monthRange(`${month}-01` as IsoDate);
  const rows = unwrap(
    await db()
      .from("orders")
      .select("production_date, status, total, payment_status, order_items(qty_kg)")
      .eq("sale_id", saleId)
      .gte("production_date", from.slice(0, 10))
      .lt("production_date", to.slice(0, 10)),
  );
  const days = new Map<string, SaleDay>();
  for (const o of rows) {
    const d = days.get(o.production_date) ?? { day: o.production_date, orders: 0, cancelled: 0, kg: 0, revenue: 0, unpaid: 0 };
    if (o.status === "cancelled") d.cancelled++;
    else {
      d.orders++;
      d.kg += o.order_items.reduce((s, i) => s + Number(i.qty_kg), 0);
      d.revenue += o.total;
      if (o.payment_status === "unpaid") d.unpaid += o.total;
    }
    days.set(o.production_date, d);
  }
  return [...days.values()].map((d) => ({ ...d, kg: Math.round(d.kg * 100) / 100 })).sort((a, b) => b.day.localeCompare(a.day));
}
