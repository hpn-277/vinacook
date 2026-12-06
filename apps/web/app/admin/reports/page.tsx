import { Download } from "lucide-react";
import Link from "next/link";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireCan } from "@/lib/auth";
import { formatKg, formatVnd } from "@noodle/core/domain/money";
import { parseReportRange, quickRanges, REPORT_BASIS_LABEL, type ReportBasis, type ReportRange, type Tally } from "@noodle/core/domain/report";
import { formatDate, type IsoDate } from "@noodle/core/domain/time";
import { today } from "@noodle/core/period";
import { salesReport } from "@noodle/core/queries/reports";

const query = (r: ReportRange) => new URLSearchParams({ from: r.from, to: r.to, basis: r.basis }).toString();

function TallyTable({ title, head, rows, label = (k) => k }: { title: string; head: string; rows: Tally[]; label?: (key: string) => string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Không có đơn.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{head}</TableHead>
                <TableHead className="text-right">Số đơn</TableHead>
                <TableHead className="text-right">Kg</TableHead>
                <TableHead className="text-right">Doanh thu</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((t) => (
                <TableRow key={t.key}>
                  <TableCell>{label(t.key)}</TableCell>
                  <TableCell className="text-right tabular-nums">{t.orders}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatKg(t.kg)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatVnd(t.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/** Orders, money and costs of a date range, with the same numbers as its Excel export. */
export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireCan("reports.view");
  const now = today();
  const range = parseReportRange(await searchParams, now);
  const report = await salesReport(range);
  const s = report.summary;

  const tiles = [
    { id: "orders", label: "Tổng đơn hàng", value: String(s.orders), note: `${s.cancelled} đơn huỷ (không tính)` },
    { id: "revenue", label: "Tổng tiền", value: formatVnd(s.revenue), note: formatKg(s.kg) },
    { id: "collected", label: "Đã thu", value: formatVnd(s.collected), note: `Chưa thu ${formatVnd(s.uncollected)}` },
    { id: "ship", label: "Phí ship ngoài", value: formatVnd(s.shipFees), note: "Mọi lần đặt ship của các đơn trong kỳ" },
    { id: "purchases", label: "Hoá đơn đầu vào", value: formatVnd(s.purchases), note: s.unpricedPurchases ? `${s.unpricedPurchases} chứng từ chưa có số tiền` : "Theo ngày hoá đơn" },
    { id: "margin", label: "Lợi nhuận gộp (ước tính)", value: formatVnd(s.margin), note: "Tổng tiền − ship ngoài − hoá đơn đầu vào" },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 [&_h1]:mb-0">
        <PageTitle>Báo cáo</PageTitle>
        <Button asChild>
          <a href={`/api/v1/reports/export?${query(range)}`} download data-testid="report-export">
            <Download />
            Tải Excel
          </a>
        </Button>
      </div>

      <div className="my-4 flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {quickRanges(now).map((q) => (
            <Button key={q.label} size="sm" variant={q.from === range.from && q.to === range.to ? "default" : "outline"} asChild>
              <Link href={`/admin/reports?${query({ ...range, from: q.from, to: q.to })}`}>{q.label}</Link>
            </Button>
          ))}
        </div>
        <AutoSubmitForm action="/admin/reports" className="flex flex-wrap items-center gap-2" data-testid="report-range">
          <Input type="date" name="from" defaultValue={range.from} aria-label="Từ ngày" className="w-auto" />
          <span className="text-muted-foreground">đến</span>
          <Input type="date" name="to" defaultValue={range.to} aria-label="Đến ngày" className="w-auto" />
          <NativeSelect name="basis" defaultValue={range.basis} aria-label="Lọc theo" className="w-auto">
            {(Object.keys(REPORT_BASIS_LABEL) as ReportBasis[]).map((b) => (
              <NativeSelectOption key={b} value={b}>
                Theo {REPORT_BASIS_LABEL[b].toLowerCase()}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </AutoSubmitForm>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {tiles.map((t) => (
          <Card key={t.id} size="sm">
            <CardContent className="flex flex-col gap-1">
              <span className="text-sm text-muted-foreground">{t.label}</span>
              <span className="text-xl font-bold tabular-nums sm:text-2xl" data-testid={`report-${t.id}`}>
                {t.value}
              </span>
              <span className="text-xs text-muted-foreground">{t.note}</span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card size="sm" className="mb-4">
        <CardHeader>
          <CardTitle>
            <h2>Theo sản phẩm</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {report.byProduct.length === 0 ? (
            <p className="text-sm text-muted-foreground">Không có đơn.</p>
          ) : (
            <Table data-testid="report-products">
              <TableHeader>
                <TableRow>
                  <TableHead>Sản phẩm</TableHead>
                  <TableHead>Quy cách</TableHead>
                  <TableHead className="text-right">Số lượng</TableHead>
                  <TableHead className="text-right">Kg</TableHead>
                  <TableHead className="text-right">Doanh thu</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.byProduct.map((p) => (
                  <TableRow key={`${p.product}|${p.pack}`}>
                    <TableCell className="font-medium">{p.product}</TableCell>
                    <TableCell>{p.pack}</TableCell>
                    <TableCell className="text-right tabular-nums">{p.qty}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatKg(p.kg)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatVnd(p.revenue)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <TallyTable title={`Theo ${REPORT_BASIS_LABEL[range.basis].toLowerCase()}`} head="Ngày" rows={report.byDay} label={(k) => formatDate(k as IsoDate)} />
        <TallyTable title="Theo NVKD" head="NVKD" rows={report.bySale} />
        <TallyTable title="Theo hình thức giao" head="Giao bởi" rows={report.byMethod} />
        <TallyTable title="Khách lẻ / xuất hoá đơn" head="Hoá đơn" rows={report.byInvoice} />
      </div>
    </>
  );
}
