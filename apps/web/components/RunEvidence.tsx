import { FileText, ImageIcon, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/ActionForm";
import { InvoiceUploadDialog } from "@/components/InvoiceUploadDialog";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@noodle/core/domain/money";
import { invoiceOpen } from "@noodle/core/domain/production-run";
import { PURCHASE_INVOICE_KIND_LABEL } from "@noodle/core/domain/purchase-invoice";
import type { ProductionRun } from "@noodle/core/queries/production-runs";

const at = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });

/** A run's delivery photo and input invoices, with upload (when allowed and the goods have left) and the admin's delete. */
export function RunEvidence({ run, canUpload, canDelete, today }: { run: ProductionRun; canUpload: boolean; canDelete: boolean; today: string }) {
  return (
    <div className="space-y-2 text-sm" data-run-evidence={`${run.factory.id}-${run.date}`}>
      {run.delivery && (
        <p className="flex flex-wrap items-center gap-x-2">
          <ImageIcon className="size-4 text-muted-foreground" />
          <a href={run.delivery.photoUrl} target="_blank" rel="noreferrer" className="text-primary underline-offset-4 hover:underline">
            Ảnh giao hàng
          </a>
          <span className="text-muted-foreground">
            · {run.delivery.by} · {at(run.delivery.at)}
          </span>
        </p>
      )}
      {run.invoices.map((i) => (
        <div key={i.id} className="flex flex-wrap items-center gap-x-2" data-invoice-id={i.id}>
          <FileText className="size-4 text-muted-foreground" />
          <a href={i.url} target="_blank" rel="noreferrer" className="text-primary underline-offset-4 hover:underline">
            {PURCHASE_INVOICE_KIND_LABEL[i.kind]} ({i.isPdf ? "PDF" : "ảnh"})
          </a>
          <span className="text-muted-foreground">
            · {i.invoiceDate}
            {i.supplierName && ` · ${i.supplierName}`}
            {i.amount != null && ` · ${formatVnd(i.amount)}`} · {i.uploadedBy}
            {i.note && ` · ${i.note}`}
          </span>
          {canDelete && (
            <ActionForm action="deleteInvoice" confirm="Xoá hoá đơn này?">
              <input type="hidden" name="id" value={i.id} />
              <Button variant="ghost" size="icon-xs" aria-label="Xoá hoá đơn">
                <Trash2 />
              </Button>
            </ActionForm>
          )}
        </div>
      ))}
      {invoiceOpen(run.status) && run.invoices.length === 0 && (
        <p className="text-amber-700">Chưa có hoá đơn đầu vào. Lô chỉ hoàn tất khi có hoá đơn hoặc bảng kê 02.</p>
      )}
      {run.status === "received" && run.invoices.length > 0 && <p className="text-muted-foreground">Đã có hoá đơn.</p>}
      {canUpload && invoiceOpen(run.status) && <InvoiceUploadDialog run={{ factoryId: run.factory.id, date: run.date }} today={today} />}
    </div>
  );
}
