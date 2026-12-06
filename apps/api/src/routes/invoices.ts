import { Hono } from "hono";
import { z } from "zod";
import { check, DomainError, unwrap } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { invoiceOpen, runStatus } from "@noodle/core/domain/production-run";
import { INVOICE_EXTENSION, invoiceAccess, invoiceFileProblem, invoiceLedger, parseInvoiceFilter, PURCHASE_INVOICE_KINDS } from "@noodle/core/domain/purchase-invoice";
import { invoiceSheet } from "@noodle/core/domain/report-sheets";
import { id } from "@noodle/core/form";
import { today } from "@noodle/core/period";
import { PERMISSIONS } from "@noodle/core/permissions";
import { purchaseInvoicesInMonth } from "@noodle/core/queries/purchase-invoices";
import { xlsx } from "@noodle/core/xlsx";
import { can, role, valid, xlsxResponse, type ApiEnv } from "../http";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ");
const text = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());

/** multipart/form-data. A factory account always uploads for its own factory, whatever `factory_id` says. */
const invoiceForm = z.object({
  file: z.instanceof(File, { message: "Chọn tệp hoá đơn" }),
  kind: z.enum(PURCHASE_INVOICE_KINDS, { message: "Chọn loại chứng từ" }),
  factory_id: z.preprocess(blank, id.optional()),
  production_date: z.preprocess(blank, isoDate.optional()),
  supplier_name: text(200),
  amount: z.preprocess(blank, z.coerce.number({ message: "Số tiền không hợp lệ" }).int("Số tiền không hợp lệ").positive("Số tiền phải > 0").optional()),
  invoice_date: z.preprocess(blank, isoDate.optional()),
  note: text(1000),
});

/** Input invoices (hoá đơn đầu vào / bảng kê 02). Linked to a production run, the first one completes the run once goods are received. */
export const invoices = new Hono<ApiEnv>()
  /** The /admin/invoices list as Excel, same `month`, `kind`, `factory` query as the page. */
  .get("/export", can("production.view"), async (c) => {
    const filter = parseInvoiceFilter(c.req.query(), today());
    const { rows } = invoiceLedger(await purchaseInvoicesInMonth(filter.month), filter);
    return xlsxResponse(xlsx([invoiceSheet(rows)]), `vinacook-hoa-don-dau-vao-${filter.month}.xlsx`);
  })
  .post("/", role(...PERMISSIONS["production.view"], "factory"), valid("form", invoiceForm), async (c) => {
    const me = c.get("staff");
    const { file, factory_id, production_date, ...fields } = c.req.valid("form");
    const factoryId = me.role === "factory" ? me.factory_id : (factory_id ?? null);
    if (!invoiceAccess(me, factoryId)) throw new DomainError("Bạn không có quyền tải hoá đơn này");

    if (production_date) {
      if (factoryId == null) throw new DomainError("Chọn xưởng của lô sản xuất");
      const jobs = unwrap(await db().from("production_jobs").select("status").eq("factory_id", factoryId).eq("date", production_date));
      if (jobs.length === 0) throw new DomainError(`Xưởng không có lô sản xuất ngày ${production_date}`);
      if (!invoiceOpen(runStatus(jobs.map((j) => j.status)))) throw new DomainError("Xưởng chưa giao hàng lô này");
    }

    const problem = invoiceFileProblem(file);
    if (problem) throw new DomainError(problem);
    const path = `${crypto.randomUUID()}.${INVOICE_EXTENSION[file.type]}`;
    await c.env.FILES.put(`invoices/${path}`, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });

    const inserted = await db()
      .from("purchase_invoices")
      .insert({ ...fields, file_path: path, content_type: file.type, factory_id: factoryId, production_date: production_date ?? null, uploaded_by: me.id });
    if (inserted.error) await c.env.FILES.delete(`invoices/${path}`);
    check(inserted);

    if (!production_date) return c.json({ message: "Đã lưu hoá đơn" });
    const completed = unwrap(await db().rpc("complete_production_runs", { p_date: production_date, p_factory_ids: [factoryId!] }));
    return c.json({ message: completed > 0 ? "Đã lưu hoá đơn. Lô sản xuất đã hoàn tất" : "Đã lưu hoá đơn. Lô sẽ hoàn tất khi công ty nhận hàng" });
  })
  /** A completed run's last invoice is refused by the database. */
  .delete("/:id", can("invoices.delete"), valid("param", z.object({ id })), async (c) => {
    const deleted = unwrap(await db().from("purchase_invoices").delete().eq("id", c.req.valid("param").id).select("file_path"));
    if (deleted.length === 0) throw new DomainError("Không tìm thấy hoá đơn");
    await c.env.FILES.delete(`invoices/${deleted[0].file_path}`);
    return c.json({ message: "Đã xoá hoá đơn" });
  });
