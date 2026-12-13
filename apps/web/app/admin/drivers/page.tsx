import Link from "next/link";
import { PageTitle } from "@/components/page-title";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireCan } from "@/lib/auth";
import { reportPeriod } from "@noodle/core/domain/kpi";
import { formatKg, formatVnd } from "@noodle/core/domain/money";
import { today } from "@noodle/core/period";
import { driverOutputReport } from "@noodle/core/queries/reports";
import { ReportPeriodPicker } from "./ReportPeriodPicker";
import { formatDate, formatMonth } from "@noodle/core/domain/time";

export default async function DriverOutputPage({ searchParams }: PageProps<"/admin/drivers">) {
  await requireCan("reports.view");
  const period = reportPeriod(await searchParams, today());
  const rows = await driverOutputReport(period);
  const month = period.kind === "month" ? period.month : period.date.slice(0, 7);
  const total = rows.reduce((t, r) => ({ delivered: t.delivered + r.delivered, kg: t.kg + r.kg, revenue: t.revenue + r.revenue, failed: t.failed + r.failed }), {
    delivered: 0,
    kg: 0,
    revenue: 0,
    failed: 0,
  });

  return (
    <>
      <PageTitle>Sản lượng tài xế {period.kind === "month" ? `tháng ${formatMonth(period.month)}` : `ngày ${formatDate(period.date)}`}</PageTitle>
      <ReportPeriodPicker action="/admin/drivers" period={period} />
      <Card size="sm">
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tài xế</TableHead>
                <TableHead className="text-right">Đơn đã giao</TableHead>
                <TableHead className="text-right">Kg đã giao</TableHead>
                <TableHead className="text-right">Doanh thu đã giao</TableHead>
                <TableHead className="text-right">Thất bại</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} className="relative" data-driver-output={r.id}>
                  <TableCell>
                    <Link href={`/admin/drivers/${r.id}?month=${month}`} className="font-medium text-primary after:absolute after:inset-0 hover:underline">
                      {r.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{r.delivered}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatKg(r.kg)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatVnd(r.revenue)}</TableCell>
                  <TableCell className={`text-right tabular-nums ${r.failed ? "text-destructive" : "text-muted-foreground"}`}>{r.failed}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Tổng</TableCell>
                <TableCell className="text-right tabular-nums">{total.delivered}</TableCell>
                <TableCell className="text-right tabular-nums">{formatKg(total.kg)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatVnd(total.revenue)}</TableCell>
                <TableCell className="text-right tabular-nums">{total.failed}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
          <p className="mt-3 text-xs text-muted-foreground">
            Đơn đã giao, kg và doanh thu tính theo giờ giao thành công. Thất bại: đơn tài xế đã chở đi (theo giờ lên xe) đang ở trạng thái Giao thất bại hoặc đã hủy sau
            khi giao thất bại; đơn được giao lại không tính. Ship ngoài không tính cho tài xế.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
