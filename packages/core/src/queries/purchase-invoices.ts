import { unwrap } from "../action";
import { db } from "../db";
import { invoiceOpen, runStatus } from "../domain/production-run";
import type { PurchaseInvoiceKind } from "../domain/purchase-invoice";
import { nextMonth } from "../factory-stats";
import { invoiceFileUrl } from "../files";

export type InvoiceRow = {
  id: number;
  kind: PurchaseInvoiceKind;
  url: string;
  isPdf: boolean;
  factoryId: number | null;
  factoryName: string | null;
  productionDate: string | null;
  supplierName: string | null;
  amount: number | null;
  invoiceDate: string;
  note: string | null;
  uploadedBy: string;
  createdAt: string;
};

/** PostgREST caps a response at max_rows (1000); a busy month can pass that. */
const PAGE = 1000;

/** Every input invoice dated (invoice_date) in `month` (YYYY-MM), newest first. */
export const purchaseInvoicesInMonth = (month: string) => purchaseInvoicesBetween(`${month}-01`, `${nextMonth(month)}-01`);

/** Every input invoice dated `from` (included) to `to` (excluded), newest first. */
export async function purchaseInvoicesBetween(from: string, to: string): Promise<InvoiceRow[]> {
  const out: InvoiceRow[] = [];
  for (let start = 0; ; start += PAGE) {
    const page = unwrap(
      await db()
        .from("purchase_invoices")
        .select("id, kind, file_path, content_type, factory_id, production_date, supplier_name, amount, invoice_date, note, created_at, factories(name), staff(name)")
        .gte("invoice_date", from)
        .lt("invoice_date", to)
        .order("invoice_date", { ascending: false })
        .order("id", { ascending: false })
        .range(start, start + PAGE - 1),
    );
    for (const i of page) {
      out.push({
        id: i.id,
        kind: i.kind,
        url: invoiceFileUrl(i.file_path),
        isPdf: i.content_type === "application/pdf",
        factoryId: i.factory_id,
        factoryName: i.factories?.name ?? null,
        productionDate: i.production_date,
        supplierName: i.supplier_name,
        amount: i.amount,
        invoiceDate: i.invoice_date,
        note: i.note,
        uploadedBy: i.staff?.name ?? "?",
        createdAt: i.created_at,
      });
    }
    if (page.length < PAGE) return out;
  }
}

export type InvoiceableRun = { factoryId: number; factoryName: string; date: string };

/** Production runs dated `since` or later whose goods have left the factory, so an invoice may link to them; newest first. */
export async function invoiceableRuns(since: string): Promise<InvoiceableRun[]> {
  const jobs = unwrap(
    await db().from("production_jobs").select("date, factory_id, status, factories(name)").gte("date", since).order("date", { ascending: false }).order("factory_id"),
  );
  return [...Map.groupBy(jobs, (j) => `${j.factory_id}|${j.date}`).values()]
    .filter((js) => invoiceOpen(runStatus(js.map((j) => j.status))))
    .map(([j]) => ({ factoryId: j.factory_id, factoryName: j.factories?.name ?? "?", date: j.date }));
}
