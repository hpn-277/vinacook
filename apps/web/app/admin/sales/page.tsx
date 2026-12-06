import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { PageTitle } from "@/components/page-title";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireCan } from "@/lib/auth";
import { formatVnd } from "@noodle/core/domain/money";
import { saleKpiReport } from "@noodle/core/queries/reports";
import { monthParam } from "@noodle/core/queries/sale";

const DEFINITIONS = [
  ["Doanh thu", "tổng giá trị đơn của NVKD được giao thành công trong tháng (theo giờ giao)."],
  ["Đã giao", "số đơn đó."],
  ["Số đơn", "đơn tính cho NVKD có ngày sản xuất trong tháng, không gồm đơn hủy."],
  ["Thất bại", "trong số đơn có ngày sản xuất trong tháng, đơn đang Giao thất bại hoặc đã hủy sau khi giao thất bại."],
  ["Khách mới", "khách thuộc NVKD có đơn đầu tiên (không tính đơn hủy) trong tháng, như trang tháng của NVKD."],
  ["Hoa hồng", "doanh thu × % hoa hồng hiện tại của NVKD."],
] as const;

export default async function SaleKpiPage({ searchParams }: PageProps<"/admin/sales">) {
  await requireCan("reports.view");
  const month = monthParam((await searchParams).month);
  const rows = await saleKpiReport(month);
  const sum = (k: "revenue" | "delivered" | "orders" | "failed" | "newCustomers" | "commission") => rows.reduce((s, r) => s + r[k], 0);

  return (
    <>
      <PageTitle>KPI NVKD tháng {month}</PageTitle>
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
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} data-sale-kpi={r.ref_code}>
                  <TableCell>
                    <div className="font-medium">{r.name}</div>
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
              </TableRow>
            </TableFooter>
          </Table>
          <dl className="mt-3 space-y-0.5 text-xs text-muted-foreground">
            {DEFINITIONS.map(([term, meaning]) => (
              <div key={term}>
                <dt className="inline font-medium">{term}:</dt> <dd className="inline">{meaning}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </>
  );
}
