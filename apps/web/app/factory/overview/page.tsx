import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { InvoiceUploadDialog } from "@/components/InvoiceUploadDialog";
import { PageTitle } from "@/components/page-title";
import { JobBadge } from "@/components/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { formatKg, formatVnd } from "@noodle/core/domain/money";
import { invoiceOpen } from "@noodle/core/domain/production-run";
import { PURCHASE_INVOICE_KIND_LABEL } from "@noodle/core/domain/purchase-invoice";
import { addDays, formatDate, formatMonth, parseIsoDate, type IsoDate } from "@noodle/core/domain/time";
import { monthRange, today } from "@noodle/core/period";
import { productionRuns } from "@noodle/core/queries/production-runs";

/** The factory's month: one row per production day with what it made and the input invoices for that day. */
export default async function FactoryOverviewPage({ searchParams }: PageProps<"/factory/overview">) {
  const me = await requireRole("factory");
  const raw = (await searchParams).month;
  const month = (typeof raw === "string" && parseIsoDate(`${raw}-01`)?.slice(0, 7)) || today().slice(0, 7);
  const { to } = monthRange(`${month}-01` as IsoDate);
  const runs = await productionRuns({ factoryId: me.factory_id!, from: `${month}-01`, to: addDays(to.slice(0, 10) as IsoDate, -1) });
  const kg = (r: (typeof runs)[number]) => r.lines.reduce((s, l) => s + l.kg, 0);

  return (
    <>
      <PageTitle>Sản lượng tháng {formatMonth(month)}</PageTitle>
      <AutoSubmitForm action="/factory/overview" className="mb-4">
        <Input type="month" name="month" defaultValue={month} aria-label="Chọn tháng" className="w-auto" />
      </AutoSubmitForm>

      <Card size="sm">
        <CardContent>
          {runs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Không có đơn trong tháng.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ngày</TableHead>
                  <TableHead>Sản phẩm</TableHead>
                  <TableHead className="text-right">Kg</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Hoá đơn</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((r) => (
                  <TableRow key={r.date} data-factory-overview-day={r.date}>
                    <TableCell className="align-top tabular-nums">{formatDate(r.date)}</TableCell>
                    <TableCell className="align-top text-xs whitespace-normal text-muted-foreground">{r.lines.map((l) => `${l.product} ${formatKg(l.kg)}`).join(", ")}</TableCell>
                    <TableCell className="text-right align-top font-medium tabular-nums">{formatKg(kg(r))}</TableCell>
                    <TableCell className="align-top">
                      <JobBadge status={r.status} />
                    </TableCell>
                    <TableCell className="align-top text-sm whitespace-normal">
                      {r.invoices.map((i) => (
                        <div key={i.id}>
                          <a href={i.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                            {PURCHASE_INVOICE_KIND_LABEL[i.kind]}
                          </a>
                          {i.amount != null && <span className="text-muted-foreground"> · {formatVnd(i.amount)}</span>}
                        </div>
                      ))}
                      {r.invoices.length === 0 && <span className={invoiceOpen(r.status) ? "text-amber-700" : "text-muted-foreground"}>Chưa có</span>}
                      {invoiceOpen(r.status) && <InvoiceUploadDialog run={{ factoryId: r.factory.id, date: r.date }} today={today()} />}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={2}>Tổng · {runs.length} ngày</TableCell>
                  <TableCell className="text-right tabular-nums">{formatKg(runs.reduce((s, r) => s + kg(r), 0))}</TableCell>
                  <TableCell colSpan={2}>{runs.reduce((s, r) => s + r.invoices.length, 0)} hoá đơn</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
