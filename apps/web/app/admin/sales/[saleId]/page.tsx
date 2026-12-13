import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { PageTitle } from "@/components/page-title";
import { OrderBadge } from "@/components/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireCan } from "@/lib/auth";
import { itemLabel } from "@noodle/core/domain/catalog";
import { db } from "@noodle/core/db";
import { formatVnd } from "@noodle/core/domain/money";
import { formatDate, type IsoDate } from "@noodle/core/domain/time";
import { monthParam, saleMonthOrders } from "@noodle/core/queries/sale";

/** One sale's orders of the month for the manager, each opening its detail. */
export default async function SaleDetailPage({ params, searchParams }: PageProps<"/admin/sales/[saleId]">) {
  await requireCan("reports.view");
  const saleId = Number((await params).saleId);
  if (!Number.isInteger(saleId)) notFound();
  const month = monthParam((await searchParams).month);
  const { data: sale } = await db().from("staff").select("id, name, phone, ref_code").eq("id", saleId).eq("role", "sale").maybeSingle();
  if (!sale) notFound();
  const orders = await saleMonthOrders(saleId, month);
  const live = orders.filter((o) => o.status !== "cancelled");

  return (
    <>
      <Link href={`/admin/sales?month=${month}`} className="mb-3 inline-block text-sm text-muted-foreground hover:text-foreground">
        ‹ KPI NVKD
      </Link>
      <PageTitle>
        {sale.name} <span className="text-base font-normal text-muted-foreground">{[sale.ref_code, sale.phone].filter(Boolean).join(" · ")}</span>
      </PageTitle>
      <AutoSubmitForm action={`/admin/sales/${saleId}`} className="mb-4">
        <Input type="month" name="month" defaultValue={month} aria-label="Chọn tháng" className="w-auto" />
      </AutoSubmitForm>

      <Card size="sm">
        <CardHeader>
          <CardTitle>
            <h2>Đơn hàng theo ngày sản xuất ({orders.length})</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">Không có đơn trong tháng.</p>
          ) : (
            <Table data-testid="sale-orders">
              <TableHeader>
                <TableRow>
                  <TableHead>Mã đơn</TableHead>
                  <TableHead>Ngày SX</TableHead>
                  <TableHead>Khách hàng</TableHead>
                  <TableHead>Hàng</TableHead>
                  <TableHead className="text-right">Tổng</TableHead>
                  <TableHead>Trạng thái</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((o) => (
                  <TableRow key={o.id} className={`relative cursor-pointer ${o.status === "cancelled" ? "opacity-60" : ""}`}>
                    <TableCell>
                      <Link href={`/admin/orders/${o.code}`} className="font-medium text-primary after:absolute after:inset-0 hover:underline">
                        {o.code}
                      </Link>
                    </TableCell>
                    <TableCell className="tabular-nums">{formatDate(o.production_date as IsoDate)}</TableCell>
                    <TableCell>
                      <div>{o.customers?.name}</div>
                      <div className="text-xs text-muted-foreground">{o.phone}</div>
                    </TableCell>
                    <TableCell className="max-w-72 min-w-44 text-xs whitespace-normal">{o.order_items.map(itemLabel).join(", ")}</TableCell>
                    <TableCell className="text-right">
                      <div className="font-medium tabular-nums">{formatVnd(o.total)}</div>
                      {o.status !== "cancelled" && (
                        <div className={`text-xs ${o.payment_status === "paid" ? "text-green-700" : "text-muted-foreground"}`}>{o.payment_status === "paid" ? "Đã trả" : "Chưa trả"}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      <OrderBadge status={o.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4}>Tổng {live.length} đơn (không tính đơn hủy)</TableCell>
                  <TableCell className="text-right tabular-nums">{formatVnd(live.reduce((s, o) => s + o.total, 0))}</TableCell>
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
