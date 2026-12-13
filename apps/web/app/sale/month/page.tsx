import Link from "next/link";
import { Fragment } from "react";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { PageTitle } from "@/components/page-title";
import { OrderBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { formatVnd } from "@noodle/core/domain/money";
import { formatDate, formatMonth, type IsoDate } from "@noodle/core/domain/time";
import { monthParam, saleMonthOrders } from "@noodle/core/queries/sale";

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

/** Every order of the sale's month by production day; commission counts only delivered orders. */
export default async function SaleMonthPage({ searchParams }: PageProps<"/sale/month">) {
  const me = await requireRole("sale");
  const month = monthParam((await searchParams).month);
  const orders = await saleMonthOrders(me.id, month);
  const pct = me.commission_pct ?? 0;
  const commission = (o: { status: string; total: number }) => (o.status === "delivered" ? Math.round((o.total * pct) / 100) : 0);
  const live = (os: typeof orders) => os.filter((o) => o.status !== "cancelled");
  const sum = (os: typeof orders, f: (o: (typeof orders)[number]) => number) => os.reduce((s, o) => s + f(o), 0);
  const days = [...Map.groupBy(orders, (o) => o.production_date)];

  return (
    <>
      <PageTitle>Đơn hàng tháng {formatMonth(month)}</PageTitle>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" asChild>
          <Link href={`/sale/month?month=${shiftMonth(month, -1)}`} aria-label="Tháng trước">
            ‹
          </Link>
        </Button>
        <AutoSubmitForm action="/sale/month">
          <Input type="month" name="month" defaultValue={month} aria-label="Chọn tháng" className="w-auto" />
        </AutoSubmitForm>
        <Button variant="outline" asChild>
          <Link href={`/sale/month?month=${shiftMonth(month, 1)}`} aria-label="Tháng sau">
            ›
          </Link>
        </Button>
      </div>

      <Card size="sm">
        <CardContent>
          {orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có đơn trong tháng này.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ngày đặt / Mã đơn</TableHead>
                  <TableHead>Khách hàng</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Doanh số</TableHead>
                  <TableHead className="text-right">Hoa hồng ({pct}%)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {days.map(([day, os]) => (
                  <Fragment key={day}>
                    <TableRow className="bg-muted/50 font-medium hover:bg-muted/50" data-month-day={day}>
                      <TableCell className="tabular-nums">
                        {formatDate(day as IsoDate)} <span className="font-normal text-muted-foreground">· {live(os).length} đơn</span>
                      </TableCell>
                      <TableCell />
                      <TableCell />
                      <TableCell className="text-right tabular-nums">{formatVnd(sum(live(os), (o) => o.total))}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatVnd(sum(os, commission))}</TableCell>
                    </TableRow>
                    {os.map((o) => (
                      <TableRow key={o.id} className={`relative ${o.status === "cancelled" ? "opacity-60" : ""}`}>
                        <TableCell className="pl-6">
                          <Link href={`/sale/orders/${o.code}`} className="text-primary after:absolute after:inset-0 hover:underline">
                            {o.code}
                          </Link>
                        </TableCell>
                        <TableCell>{o.customers?.name}</TableCell>
                        <TableCell>
                          <OrderBadge status={o.status} />
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground tabular-nums">{formatVnd(o.total)}</TableCell>
                        <TableCell className="text-right text-muted-foreground tabular-nums">{o.status === "delivered" ? formatVnd(commission(o)) : "—"}</TableCell>
                      </TableRow>
                    ))}
                  </Fragment>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={3}>Tổng · {live(orders).length} đơn (không tính đơn hủy)</TableCell>
                  <TableCell className="text-right tabular-nums">{formatVnd(sum(live(orders), (o) => o.total))}</TableCell>
                  <TableCell className="text-right tabular-nums" data-testid="sale-commission">
                    {formatVnd(sum(orders, commission))}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
