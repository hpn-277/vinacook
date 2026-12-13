import Link from "next/link";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { PageTitle } from "@/components/page-title";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireCan } from "@/lib/auth";
import { formatVnd } from "@noodle/core/domain/money";
import { saleKpiReport } from "@noodle/core/queries/reports";
import { monthParam } from "@noodle/core/queries/sale";
import { formatMonth } from "@noodle/core/domain/time";

export default async function SaleKpiPage({ searchParams }: PageProps<"/admin/sales">) {
  await requireCan("reports.view");
  const month = monthParam((await searchParams).month);
  const rows = await saleKpiReport(month);
  const sum = (k: "revenue" | "delivered" | "orders" | "failed" | "newCustomers" | "commission" | "bonusCustomers" | "bonus") => rows.reduce((s, r) => s + r[k], 0);

  return (
    <>
      <PageTitle>KPI NVKD tháng {formatMonth(month)}</PageTitle>
      <AutoSubmitForm action="/admin/sales" className="mb-4">
        <Input type="month" name="month" defaultValue={month} aria-label="Chọn tháng" className="w-auto" />
      </AutoSubmitForm>
      <Card size="sm">
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>NVKD</TableHead>
                <TableHead className="text-right">Doanh thu</TableHead>
                <TableHead className="text-right">Đã giao</TableHead>
                <TableHead className="text-right">Số đơn</TableHead>
                <TableHead className="text-right">Thất bại</TableHead>
                <TableHead className="text-right">Khách mới</TableHead>
                <TableHead className="text-right">Hoa hồng</TableHead>
                <TableHead className="text-right">Thưởng KH mới</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} data-sale-kpi={r.ref_code} className="relative cursor-pointer">
                  <TableCell>
                    <Link href={`/admin/sales/${r.id}?month=${month}`} className="font-medium text-primary after:absolute after:inset-0 hover:underline">
                      {r.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {r.ref_code} · {r.commissionPct}%
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatVnd(r.revenue)}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.delivered}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.orders}</TableCell>
                  <TableCell className={`text-right tabular-nums ${r.failed ? "text-destructive" : "text-muted-foreground"}`}>{r.failed}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.newCustomers}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatVnd(r.commission)}</TableCell>
                  <TableCell className="text-right tabular-nums" data-testid="sale-bonus">
                    {formatVnd(r.bonus)}
                    <div className="text-xs text-muted-foreground">{r.bonusCustomers} khách</div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Tổng</TableCell>
                <TableCell className="text-right tabular-nums">{formatVnd(sum("revenue"))}</TableCell>
                <TableCell className="text-right tabular-nums">{sum("delivered")}</TableCell>
                <TableCell className="text-right tabular-nums">{sum("orders")}</TableCell>
                <TableCell className="text-right tabular-nums">{sum("failed")}</TableCell>
                <TableCell className="text-right tabular-nums">{sum("newCustomers")}</TableCell>
                <TableCell className="text-right tabular-nums">{formatVnd(sum("commission"))}</TableCell>
                <TableCell className="text-right tabular-nums">{formatVnd(sum("bonus"))}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
