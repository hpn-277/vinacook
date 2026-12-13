import Link from "next/link";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { unwrap } from "@noodle/core/action";
import { requireCan } from "@/lib/auth";
import { db } from "@noodle/core/db";
import { formatKg, formatVnd } from "@noodle/core/domain/money";
import { parseIsoDate, formatDate, formatMonth } from "@noodle/core/domain/time";
import { today } from "@noodle/core/period";

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function OverviewPage({ searchParams }: PageProps<"/admin">) {
  await requireCan("reports.view");
  const raw = (await searchParams).month;
  const month = (typeof raw === "string" && parseIsoDate(`${raw}-01`)?.slice(0, 7)) || today().slice(0, 7);
  const rows = unwrap(await db().rpc("daily_overview", { p_from: `${month}-01`, p_to: `${shiftMonth(month, 1)}-01` }));
  const sum = (k: "orders" | "delivered" | "kg" | "revenue" | "paid" | "unpaid") => rows.reduce((s, r) => s + Number(r[k]), 0);
  const totals = { orders: sum("orders"), delivered: sum("delivered"), kg: sum("kg"), revenue: sum("revenue"), paid: sum("paid"), unpaid: sum("unpaid") };

  return (
    <>
      <PageTitle>Tổng quan tháng {formatMonth(month)}</PageTitle>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" asChild>
          <Link href={`/admin?month=${shiftMonth(month, -1)}`} aria-label="Tháng trước">‹</Link>
        </Button>
        <AutoSubmitForm action="/admin">
          <Input type="month" name="month" defaultValue={month} aria-label="Chọn tháng" className="w-auto" />
        </AutoSubmitForm>
        <Button variant="outline" asChild>
          <Link href={`/admin?month=${shiftMonth(month, 1)}`} aria-label="Tháng sau">›</Link>
        </Button>
      </div>

      <Card size="sm">
        <CardHeader>
          <CardTitle>
            <h2>Chi tiết theo ngày</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có đơn trong tháng này.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ngày</TableHead>
                  <TableHead className="text-right">Số đơn</TableHead>
                  <TableHead className="text-right">Giao thành công</TableHead>
                  <TableHead className="text-right">Kg</TableHead>
                  <TableHead className="text-right">Doanh thu</TableHead>
                  <TableHead className="text-right">Đã thu</TableHead>
                  <TableHead className="text-right">Chưa thu</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...rows].reverse().map((r) => (
                  <TableRow key={r.day} className="relative" data-overview-day={r.day}>
                    <TableCell>
                      <Link href={`/admin/orders?date=${r.day}`} className="font-medium text-primary after:absolute after:inset-0 hover:underline">
                        {formatDate(r.day)}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.orders}
                      {r.cancelled > 0 && <span className="text-muted-foreground"> (+{r.cancelled} hủy)</span>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.delivered}/{r.orders}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatKg(Number(r.kg))}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatVnd(r.revenue)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatVnd(r.paid)}</TableCell>
                    <TableCell className={`text-right tabular-nums ${r.unpaid ? "text-destructive" : "text-muted-foreground"}`}>{formatVnd(r.unpaid)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell>Tổng</TableCell>
                  <TableCell className="text-right tabular-nums">{totals.orders}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {totals.delivered}/{totals.orders}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatKg(totals.kg)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatVnd(totals.revenue)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatVnd(totals.paid)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatVnd(totals.unpaid)}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
