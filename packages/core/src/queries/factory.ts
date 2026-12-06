import { unwrap } from "../action";
import { db } from "../db";
import { goodsReceived, type ProductStatus } from "../domain/status";
import { DELIVERY_WINDOW_DAYS } from "../domain/delivery-date";
import { addDays, parseIsoDate } from "../domain/time";
import { jobKg, jobsInMonth } from "../factory-stats";
import { today } from "../period";
import { packsByDay, productionRuns, type ProductionRun, type RunLine } from "./production-runs";

/** `run` null: the day is not sent yet, so `rows` are the expected demand for the factory's products (status null). */
export type FactoryDay = { date: string; label: string; closed: boolean; rows: RunLine[]; run: ProductionRun | null };

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/**
 * Today and tomorrow, any later production day already holding orders (orders placed ahead for a chosen delivery
 * date), then earlier runs still waiting for delivery or an invoice. Only totals per product and pack:
 * a factory never sees single orders or customers.
 */
export async function factoryDays(factoryId: number): Promise<FactoryDay[]> {
  const date = today();
  // Production is the day before delivery, and delivery can be chosen up to DELIVERY_WINDOW_DAYS past the default.
  const horizon = addDays(date, DELIVERY_WINDOW_DAYS + 1);
  const [runs, earlier, closedDays, products] = await Promise.all([
    productionRuns({ factoryId, from: date, to: horizon }),
    productionRuns({ factoryId, from: addDays(date, -60), to: addDays(date, -1), notCompleted: true }),
    db().from("production_days").select("date").eq("status", "closed").gte("date", date).lte("date", horizon).then(unwrap),
    db().from("products").select("id, name").eq("factory_id", factoryId).then(unwrap),
  ]);
  const closed = new Set(closedDays.map((d) => d.date));
  const productIds = products.map((p) => p.id);
  const draftItems = productIds.length
    ? (
        await db()
          .from("order_items")
          .select("qty_kg, product_id, orders!inner(production_date, status)")
          .gte("orders.production_date", date)
          .lte("orders.production_date", horizon)
          .eq("orders.status", "placed")
          .in("product_id", productIds)
          .then(unwrap)
      ).filter((i) => !closed.has(i.orders.production_date))
    : [];
  const dates = [...new Set([date, addDays(date, 1), ...runs.map((r) => r.date), ...draftItems.map((i) => i.orders.production_date)])].sort();
  const draftPacks = await packsByDay(
    dates.filter((d) => !closed.has(d)),
    productIds,
    ["placed"],
  );
  const productName = new Map(products.map((p) => [p.id, p.name]));

  function draftRows(day: string): RunLine[] {
    const byProduct = new Map<number, RunLine>();
    for (const i of draftItems.filter((i) => i.orders.production_date === day)) {
      const row = byProduct.get(i.product_id) ?? {
        key: String(i.product_id),
        product: productName.get(i.product_id) ?? "?",
        kg: 0,
        packs: draftPacks.get(`${day}|${i.product_id}`) ?? [],
        status: null,
      };
      row.kg += i.qty_kg;
      byProduct.set(i.product_id, row);
    }
    return [...byProduct.values()].sort((a, b) => a.product.localeCompare(b.product, "vi"));
  }

  const label = (d: string) => (d === date ? "Hôm nay" : d === addDays(date, 1) ? "Ngày mai" : `Ngày ${dm(d)}`);
  const upcoming = dates.map((d): FactoryDay => {
    const isClosed = closed.has(d);
    const run = isClosed ? (runs.find((r) => r.date === d) ?? null) : null;
    return { date: d, label: label(d), closed: isClosed, rows: isClosed ? (run?.lines ?? []) : draftRows(d), run };
  });
  return [...upcoming, ...earlier.map((run): FactoryDay => ({ date: run.date, label: `Ngày ${dm(run.date)}`, closed: true, rows: run.lines, run }))];
}

/** `month` is "YYYY-MM" from the client; anything else falls back to the current month. */
export async function factoryMonth(factoryId: number, month?: string) {
  const m = (month && parseIsoDate(`${month}-01`)?.slice(0, 7)) || today().slice(0, 7);
  const jobs = await jobsInMonth(m, factoryId);

  const produced = jobs.filter((j) => goodsReceived(j.status));
  const producedKg = produced.reduce((s, j) => s + jobKg(j), 0);
  const inProgressKg = jobs.filter((j) => !goodsReceived(j.status)).reduce((s, j) => s + j.qty_kg, 0);

  const byProduct = new Map<string, number>();
  for (const j of produced) byProduct.set(j.products?.name ?? "?", (byProduct.get(j.products?.name ?? "?") ?? 0) + jobKg(j));

  const days = [...new Set(jobs.map((j) => j.date))].map((date) => {
    const dayJobs = jobs.filter((j) => j.date === date);
    return {
      date,
      pending: dayJobs.some((j) => !goodsReceived(j.status)),
      jobs: dayJobs.map((j) => ({ product: j.products?.name ?? "?", kg: jobKg(j) })),
      kg: dayJobs.reduce((s, j) => s + jobKg(j), 0),
    };
  });

  return {
    month: m,
    producedKg,
    producedCount: produced.length,
    inProgressKg,
    products: [...byProduct].sort((a, b) => b[1] - a[1]).map(([name, kg]) => ({ name, kg })),
    days,
  };
}

export type FactoryProduct = {
  id: number;
  name: string;
  /** đ/kg of each pack; a factory proposes one price for all packs, the admin may then set each pack apart. */
  pack_prices: number[];
  description: string | null;
  image_url: string | null;
  status: ProductStatus;
  reject_reason: string | null;
  active: boolean;
};

export async function factoryProducts(factoryId: number): Promise<FactoryProduct[]> {
  const rows = unwrap(
    await db()
      .from("products")
      .select("id, name, description, image_url, status, reject_reason, active, product_packs(price_per_kg)")
      .eq("factory_id", factoryId)
      .order("id", { ascending: false }),
  );
  return rows.map(({ product_packs, ...p }) => ({ ...p, pack_prices: product_packs.map((pk) => pk.price_per_kg) }));
}
