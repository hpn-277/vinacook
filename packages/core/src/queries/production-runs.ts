import { unwrap } from "../action";
import { db } from "../db";
import { packTotals, runStatus, type PackTotal } from "../domain/production-run";
import type { PurchaseInvoiceKind } from "../domain/purchase-invoice";
import type { JobStatus } from "../domain/status";
import { deliveryPhotoUrl, invoiceFileUrl } from "../files";

export type RunLine = { key: string; product: string; kg: number; packs: PackTotal[]; status: JobStatus | null };
export type RunInvoice = {
  id: number;
  kind: PurchaseInvoiceKind;
  url: string;
  isPdf: boolean;
  supplierName: string | null;
  amount: number | null;
  invoiceDate: string;
  note: string | null;
  uploadedBy: string;
  createdAt: string;
};
export type ProductionRun = {
  date: string;
  factory: { id: number; name: string };
  status: JobStatus;
  lines: RunLine[];
  delivery: { photoUrl: string; at: string; by: string } | null;
  invoices: RunInvoice[];
};

/** Orders whose packs count toward production: everything past review that was not cancelled. */
const COUNTED = ["placed", "in_production", "ready", "assigned", "out_for_delivery", "delivered", "failed"] as const;

/** Pack totals per "date|product_id" for these dates and products, summed over orders. */
export async function packsByDay(dates: string[], productIds: number[], orderStatuses: readonly (typeof COUNTED)[number][] = COUNTED) {
  if (dates.length === 0 || productIds.length === 0) return new Map<string, PackTotal[]>();
  const items = unwrap(
    await db()
      .from("order_items")
      .select("product_id, pack_name, kg_per_unit, pack_qty, orders!inner(production_date, status)")
      .in("orders.production_date", dates)
      .in("orders.status", orderStatuses)
      .in("product_id", productIds),
  );
  const out = new Map<string, PackTotal[]>();
  for (const date of dates) {
    for (const [productId, packs] of packTotals(items.filter((i) => i.orders.production_date === date))) out.set(`${date}|${productId}`, packs);
  }
  return out;
}

type RunFilter = { factoryId?: number; dates?: string[]; from?: string; to?: string; notCompleted?: boolean };

/** Production runs (one factory, one date) with their lines, delivery photo and input invoices, newest first. */
export async function productionRuns(filter: RunFilter): Promise<ProductionRun[]> {
  let q = db().from("production_jobs").select("id, date, qty_kg, status, product_id, factory_id, products(name), factories(name)");
  if (filter.factoryId) q = q.eq("factory_id", filter.factoryId);
  if (filter.dates) q = q.in("date", filter.dates);
  if (filter.from) q = q.gte("date", filter.from);
  if (filter.to) q = q.lte("date", filter.to);
  if (filter.notCompleted) q = q.neq("status", "completed");
  const jobs = unwrap(await q.order("date", { ascending: false }).order("product_id").order("id"));
  if (jobs.length === 0) return [];

  const dates = [...new Set(jobs.map((j) => j.date))];
  const factoryIds = [...new Set(jobs.map((j) => j.factory_id))];
  const [packs, deliveries, invoices] = await Promise.all([
    packsByDay(dates, [...new Set(jobs.map((j) => j.product_id))]),
    db().from("factory_deliveries").select("date, factory_id, photo_path, created_at, staff(name)").in("date", dates).in("factory_id", factoryIds).then(unwrap),
    db()
      .from("purchase_invoices")
      .select("id, kind, file_path, content_type, supplier_name, amount, invoice_date, note, created_at, production_date, factory_id, staff(name)")
      .in("production_date", dates)
      .in("factory_id", factoryIds)
      .order("id")
      .then(unwrap),
  ]);

  const runs = Map.groupBy(jobs, (j) => `${j.date}|${j.factory_id}`);
  return [...runs.values()].map((js) => {
    const { date, factory_id } = js[0];
    const delivery = deliveries.find((d) => d.date === date && d.factory_id === factory_id);
    return {
      date,
      factory: { id: factory_id, name: js[0].factories?.name ?? "?" },
      status: runStatus(js.map((j) => j.status)),
      lines: js.map((j) => ({ key: String(j.id), product: j.products?.name ?? "?", kg: j.qty_kg, packs: packs.get(`${date}|${j.product_id}`) ?? [], status: j.status })),
      delivery: delivery ? { photoUrl: deliveryPhotoUrl(delivery.photo_path), at: delivery.created_at, by: delivery.staff?.name ?? "?" } : null,
      invoices: invoices
        .filter((i) => i.production_date === date && i.factory_id === factory_id)
        .map((i) => ({
          id: i.id,
          kind: i.kind,
          url: invoiceFileUrl(i.file_path),
          isPdf: i.content_type === "application/pdf",
          supplierName: i.supplier_name,
          amount: i.amount,
          invoiceDate: i.invoice_date,
          note: i.note,
          uploadedBy: i.staff?.name ?? "?",
          createdAt: i.created_at,
        })),
    };
  });
}
