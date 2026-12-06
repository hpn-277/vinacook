import { Download, FileText, Trash2 } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { InvoiceUploadDialog } from "@/components/InvoiceUploadDialog";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { requireCan } from "@/lib/auth";
import { unwrap } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { formatVnd } from "@noodle/core/domain/money";
import { canDeleteInvoice, invoiceLedger, parseInvoiceFilter, PURCHASE_INVOICE_KIND_LABEL, PURCHASE_INVOICE_KINDS } from "@noodle/core/domain/purchase-invoice";
import { addDays, type IsoDate } from "@noodle/core/domain/time";
import { today } from "@noodle/core/period";
import { invoiceableRuns, purchaseInvoicesInMonth } from "@noodle/core/queries/purchase-invoices";

const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** How far back the upload form offers production runs to link; older runs take their invoice on the factory's page. */
const RUN_WINDOW_DAYS = 45;

/** Every input invoice of a month, filtered by kind and factory, with totals; upload for any supplier and the admin's delete. */
export default async function PurchaseInvoicesPage({ searchParams }: PageProps<"/admin/invoices">) {
  const me = await requireCan("production.view");
  const now = today();
  const filter = parseInvoiceFilter(await searchParams, now);
  const [all, factories, runs] = await Promise.all([
    purchaseInvoicesInMonth(filter.month),
    db().from("factories").select("id, name").order("name").then(unwrap),
    invoiceableRuns(addDays(now as IsoDate, -RUN_WINDOW_DAYS)),
  ]);
  const ledger = invoiceLedger(all, filter);
  const canDelete = canDeleteInvoice(me);
  const exportQuery = new URLSearchParams({ month: filter.month, ...(filter.kind && { kind: filter.kind }), ...(filter.factory != null && { factory: String(filter.factory) }) });

  const tiles = [
    { id: "count", label: "Số chứng từ", value: String(ledger.count), note: `tháng ${filter.month.slice(5)}/${filter.month.slice(0, 4)}` },
    { id: "amount", label: "Tổng tiền", value: formatVnd(ledger.amount), note: ledger.unpriced ? `${ledger.unpriced} chứng từ chưa có số tiền` : "Đủ số tiền" },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 [&_h1]:mb-0">
        <PageTitle>Hoá đơn đầu vào</PageTitle>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <a href={`/api/v1/invoices/export?${exportQuery}`} download data-testid="invoice-export">
              <Download />
              Tải Excel
            </a>
          </Button>
          <InvoiceUploadDialog runs={runs} today={now} />
        </div>
      </div>

      <AutoSubmitForm action="/admin/invoices" className="my-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" data-testid="invoice-filters">
        <Input type="month" name="month" defaultValue={filter.month} aria-label="Tháng" className="col-span-2 sm:w-auto" />
        <NativeSelect name="kind" defaultValue={filter.kind ?? ""} aria-label="Loại chứng từ" className="w-full sm:w-auto">
          <NativeSelectOption value="">Mọi loại</NativeSelectOption>
          {PURCHASE_INVOICE_KINDS.map((k) => (
            <NativeSelectOption key={k} value={k}>
              {PURCHASE_INVOICE_KIND_LABEL[k]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect name="factory" defaultValue={filter.factory == null ? "" : String(filter.factory)} aria-label="Xưởng" className="w-full sm:w-auto">
          <NativeSelectOption value="">Mọi xưởng</NativeSelectOption>
          <NativeSelectOption value="none">Không thuộc xưởng</NativeSelectOption>
          {factories.map((f) => (
            <NativeSelectOption key={f.id} value={f.id}>
              {f.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </AutoSubmitForm>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:max-w-xl">
        {tiles.map((t) => (
          <Card key={t.label} size="sm">
            <CardContent className="flex flex-col gap-1">
              <span className="text-sm text-muted-foreground">{t.label}</span>
              <span className="text-xl font-bold tabular-nums sm:text-2xl" data-testid={`invoice-total-${t.id}`}>
                {t.value}
              </span>
              <span className="text-xs text-muted-foreground">{t.note}</span>
            </CardContent>
          </Card>
        ))}
      </div>

      {ledger.rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Không có chứng từ.</p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card" data-testid="invoice-list">
          {ledger.rows.map((i) => (
            <li key={i.id} className="flex gap-3 p-3" data-invoice-id={i.id}>
              <a href={i.url} target="_blank" rel="noreferrer" className="shrink-0" aria-label={`Mở tệp ${PURCHASE_INVOICE_KIND_LABEL[i.kind]}`}>
                {i.isPdf ? (
                  <span className="flex size-16 flex-col items-center justify-center gap-1 rounded-md border bg-muted text-xs text-muted-foreground">
                    <FileText className="size-6" />
                    PDF
                  </span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- served by the API's /files route, not optimisable
                  <img src={i.url} alt="" loading="lazy" className="size-16 rounded-md border object-cover" />
                )}
              </a>
              <div className="min-w-0 flex-1 space-y-0.5 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-medium">
                    {PURCHASE_INVOICE_KIND_LABEL[i.kind]}
                    {i.supplierName && ` · ${i.supplierName}`}
                  </span>
                  <span className="font-semibold tabular-nums">{i.amount != null ? formatVnd(i.amount) : "—"}</span>
                </div>
                <p className="text-muted-foreground">
                  {dmy(i.invoiceDate)} ·{" "}
                  {i.factoryId == null ? (
                    "Không thuộc xưởng"
                  ) : (
                    <Link href={`/admin/factories/${i.factoryId}${i.productionDate ? `?month=${i.productionDate.slice(0, 7)}` : ""}`} className="hover:underline">
                      {i.factoryName}
                      {i.productionDate && ` · lô ${dmy(i.productionDate)}`}
                    </Link>
                  )}
                </p>
                {i.note && <p className="break-words">{i.note}</p>}
                <p className="text-xs text-muted-foreground">Tải lên: {i.uploadedBy}</p>
              </div>
              {canDelete && (
                <ActionForm action="deleteInvoice" confirm="Xoá hoá đơn này?" className="shrink-0">
                  <input type="hidden" name="id" value={i.id} />
                  <Button variant="ghost" size="icon-sm" aria-label="Xoá hoá đơn">
                    <Trash2 />
                  </Button>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
