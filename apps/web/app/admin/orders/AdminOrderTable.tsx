import Link from "next/link";
import { deliveryArea } from "@noodle/core/domain/destination";
import { orderLeft, orderMoves } from "@noodle/core/domain/status";
import { can } from "@noodle/core/permissions";
import type { StaffRole } from "@noodle/core/staff";
import { NO_DRIVER } from "./row-filters";
import { OrderRowMenu } from "@/components/OrderRowMenu";
import { OrderBadge } from "@/components/status-badge";
import { Returned, type AdminOrder } from "@/components/AdminOrderCard";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { itemLabel } from "@noodle/core/domain/catalog";
import { formatVnd } from "@noodle/core/domain/money";
import { formatDate } from "@noodle/core/domain/time";

export function AdminOrderTable({ orders, role }: { orders: AdminOrder[]; role: StaffRole }) {
  const dispatch = can(role, "orders.dispatch");
  const live = orders.filter((o) => o.status !== "cancelled");
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Khách hàng</TableHead>
          <TableHead>Hàng</TableHead>
          <TableHead className="text-right">Tổng</TableHead>
          <TableHead>Trạng thái</TableHead>
          <TableHead>NVKD</TableHead>
          <TableHead className="w-10 text-center">Thao tác</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {orders.map((o) => (
          <TableRow key={o.id} data-order-code={o.code} data-district={deliveryArea(o)} data-driver={o.driver ? String(o.driver.id) : NO_DRIVER}
            className={`relative cursor-pointer ${o.status === "cancelled" ? "opacity-60" : ""} ${orderLeft(o.status) ? "bg-yellow-100 hover:bg-yellow-200 dark:bg-yellow-950/60 dark:hover:bg-yellow-900/60" : ""}`}
          >
            <TableCell>
              <div className="flex items-start gap-2">
                {dispatch && o.status === "ready" && (
                  <input
                    type="checkbox"
                    form="dispatch-form"
                    name="order_id"
                    value={o.id}
                    aria-label={`Chọn ${o.code}`}
                    className="relative z-10 mt-0.5 size-4 cursor-pointer accent-primary"
                  />
                )}
                <div>
                  <Link href={`/admin/orders/${o.code}`} aria-label={o.code} className="font-medium text-primary after:absolute after:inset-0 hover:underline">
                    {o.customers?.name}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    {o.phone} · {deliveryArea(o)} · Giao {formatDate(o.delivery_date)}
                  </div>
                </div>
              </div>
            </TableCell>
            <TableCell className="max-w-72 min-w-44 text-xs whitespace-normal">
              {o.order_items.map((i) => itemLabel(i)).join(", ")}
              {o.invoice_company && <div className="mt-0.5 text-muted-foreground">HĐ: {o.invoice_company}</div>}
              {o.note && <div className="mt-0.5 text-muted-foreground">Ghi chú: {o.note}</div>}
              {o.fail_reason && <div className="mt-0.5 text-destructive">Thất bại: {o.fail_reason}</div>}
              <Returned order={o} className="mt-0.5" />
            </TableCell>
            <TableCell className="text-right">
              <div className="font-medium tabular-nums">{formatVnd(o.total)}</div>
              {o.status !== "cancelled" && (
                <div className={`mt-0.5 text-xs ${o.payment_status === "paid" ? "text-green-700" : "text-muted-foreground"}`}>{o.payment_status === "paid" ? "Đã trả" : "Chưa trả"}</div>
              )}
            </TableCell>
            <TableCell>
              <OrderBadge status={o.status} />
              {o.ship_carrier && <div className="mt-0.5 text-xs text-muted-foreground">Ship ngoài · {o.ship_carrier}</div>}
              {o.status === "pending_review" && !o.sale && <div className="mt-0.5 text-xs text-muted-foreground">khách vãng lai</div>}
              {o.review_note && <div className="mt-0.5 max-w-48 text-xs whitespace-normal text-destructive">{o.review_note}</div>}
            </TableCell>
            <TableCell>{o.sale?.name ?? "—"}</TableCell>
            <TableCell>
              <div className="relative z-10 flex justify-center">
                <OrderRowMenu order={o} moves={orderMoves(role, o.status)} review={can(role, "orders.review")} pay={can(role, "payments.settle")} unpayHref={`/admin/orders/${o.code}#thanh-toan`} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      {live.length > 0 && (
        <TableFooter>
          <TableRow>
            <TableCell colSpan={2}>Tổng {live.length} đơn (không tính đơn hủy)</TableCell>
            <TableCell className="text-right tabular-nums">{formatVnd(live.reduce((s, o) => s + o.total, 0))}</TableCell>
            <TableCell colSpan={3} />
          </TableRow>
        </TableFooter>
      )}
    </Table>
  );
}
