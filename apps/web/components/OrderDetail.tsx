import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ActionForm } from "@/components/ActionForm";
import { OrderActions, PaymentLabel, Returned } from "@/components/AdminOrderCard";
import { ExternalShip } from "@/components/ExternalShip";
import { EditContact } from "@/components/EditContact";
import { ShippingInfo } from "@/components/ShippingInfo";
import { dialable, formatDestination } from "@noodle/core/domain/destination";
import { invoiceLabel } from "@noodle/core/domain/invoice";
import { PaymentPanel } from "@/components/PaymentPanel";
import { ReviewActions } from "@/components/ReviewActions";
import { JobBadge, OrderBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { lineLabel } from "@noodle/core/domain/catalog";
import { CONTACT_EDITABLE, orderMoves, selfCancellable } from "@noodle/core/domain/status";
import { can } from "@noodle/core/permissions";
import { amountDue, formatKg, formatVnd } from "@noodle/core/domain/money";
import { OrderCharges } from "@/components/OrderCharges";
import { SHIP_FAIL_REASON_LABEL, SHIP_STATUS_LABEL } from "@noodle/core/domain/shipping";
import { formatDate } from "@noodle/core/domain/time";
import { orderDetail, type OrderViewer } from "@noodle/core/queries/order-detail";

const cancelTime = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-2 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/**
 * Full order page. Office staff see payment and the factory jobs; which controls show follows the viewer's capabilities
 * (packages/core/src/permissions.ts): the accountant reads everything and may only mark payment.
 * A sale sees only orders credited to them, read-only.
 */
export async function OrderDetail({
  code,
  viewer,
}: {
  code: string;
  viewer: OrderViewer;
}) {
  const office = viewer.role !== "sale";
  const edit = can(viewer.role, "orders.edit");
  const base = office ? "/admin/orders" : "/sale/orders";
  const detail = await orderDetail(code, viewer);
  if (!detail) notFound();
  const { order, invoice, creatorLabel, customerSince, photo, shipments, kg, commission, timeline, jobs, history } = detail;
  const moves = office ? orderMoves(viewer.role, order.status) : [];
  const goods = order.items.reduce((sum, i) => sum + i.line_total, 0);
  const owner = order.customer?.owner;
  const canReview =
    order.status === "pending_review" && can(viewer.role, "orders.review") && (viewer.role !== "sale" || order.sale_id === viewer.saleId);

  return (
    <>
      <Link
        href={office ? `/admin/orders?date=${order.production_date}` : "/sale"}
        className="mb-3 inline-block text-sm text-muted-foreground hover:text-foreground"
      >
        {office ? `‹ Đơn hàng ngày ${order.production_date}` : "‹ Tổng quan"}
      </Link>
      <div
        className="mb-4 flex flex-wrap items-center gap-2"
        data-order-code={order.code}
      >
        <h1 className="text-xl font-bold tracking-tight">{order.code}</h1>
        <OrderBadge status={order.status} />
        <PaymentLabel order={order} />
        <span className="ml-auto text-xl font-bold tabular-nums" data-testid="order-due">
          {formatVnd(amountDue(order))}
        </span>
        {(order.review_note || order.reviewer) && order.status !== "pending_review" && (
          <p className="w-full text-sm text-muted-foreground" data-testid="review-note">
            {order.review_note ? "Không hợp lệ" : "Đã duyệt"}
            {order.reviewer && ` bởi ${order.reviewer.name}`}
            {order.review_note && `: ${order.review_note}`}
          </p>
        )}
        {order.status === "cancelled" && order.cancelled_by && (
          <p className="w-full text-sm text-muted-foreground" data-testid="cancel-record">
            Đã huỷ bởi {order.cancelled_by === "customer" ? "khách hàng" : (order.canceller?.name ?? "nhân viên")}
            {order.cancelled_at && ` lúc ${cancelTime.format(new Date(order.cancelled_at))}`}
          </p>
        )}
        {viewer.role === "sale" && selfCancellable(order.status) && order.sale_id === viewer.saleId && (
          <ActionForm action="saleCancelOrder" confirm={`Huỷ đơn ${order.code}?`} className="w-full">
            <input type="hidden" name="code" value={order.code} />
            <Button variant="destructive" size="sm">
              Huỷ đơn
            </Button>
          </ActionForm>
        )}
        {canReview && (
          <div className="w-full">
            <ReviewActions order={order} />
          </div>
        )}
        {moves.length > 0 && (
          <div className="flex w-full flex-wrap gap-2">
            <OrderActions order={order} moves={moves} />
          </div>
        )}
        {can(viewer.role, "orders.ship") && (order.status === "ready" || (order.status === "out_for_delivery" && order.ship_carrier)) && (
          <div className="w-full">
            <ExternalShip order={order} />
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Khách hàng & giao hàng">
          <dl className="text-sm">
            <Row label="Khách hàng">{order.customer?.name}</Row>
            <Row label="Số điện thoại">
              <a href={`tel:${dialable(order.phone, order.country)}`} className="text-primary">
                {order.phone}
              </a>
            </Row>
            <Row label="Ngày giao">
              <span data-testid="delivery-date">Sáng {formatDate(order.delivery_date)} (rời kho HCM)</span>
            </Row>
            <Row label="Địa chỉ giao">
              {formatDestination(order)}
              {edit && CONTACT_EDITABLE(order.status) && (
                <div className="mt-1">
                  <EditContact order={order} />
                </div>
              )}
            </Row>
            <Row label="Hoá đơn">
              <span data-testid="invoice">
                {invoiceLabel(invoice)}
                {invoice && (
                  <span className="block text-muted-foreground">
                    {invoice.address}
                    <br />
                    {invoice.email}
                  </span>
                )}
              </span>
            </Row>
            {order.note && <Row label="Ghi chú">{order.note}</Row>}
            <Row label="Khách từ">
              {customerSince ?? "—"}
            </Row>
            {!order.ship_carrier && (
              <Row label="Tài xế">
                {order.driver ? (
                  <>
                    {order.driver.name}
                    {order.driver_contact?.phone && (
                      <>
                        {" · "}
                        <a
                          href={`tel:${order.driver_contact.phone}`}
                          className="text-primary"
                        >
                          {order.driver_contact.phone}
                        </a>
                      </>
                    )}
                  </>
                ) : (
                  "—"
                )}
              </Row>
            )}
            {shipments.map((s, i) => (
              <Row key={s.id} label="Ship ngoài">
                <div data-testid="shipment">
                  <span className="font-medium">{s.name}</span> · {formatVnd(s.fee)} · {SHIP_STATUS_LABEL[s.status]}
                </div>
                {(s.shipper_name || s.shipper_phone) && (
                  <div>
                    Shipper: {s.shipper_name}
                    {s.shipper_name && s.shipper_phone && " · "}
                    {s.shipper_phone && (
                      <a href={`tel:${s.shipper_phone}`} className="text-primary">
                        {s.shipper_phone}
                      </a>
                    )}
                  </div>
                )}
                {s.note && <div className="text-muted-foreground">{s.note}</div>}
                <div className="text-xs text-muted-foreground">
                  Đặt lúc {s.at}
                  {s.booker && ` bởi ${s.booker.name}`}
                </div>
                {s.fail_reason && !(order.status === "failed" && i === 0) && (
                  <div className="text-destructive">
                    {SHIP_FAIL_REASON_LABEL[s.fail_reason]}
                    {s.fail_note && `: ${s.fail_note}`}
                  </div>
                )}
                <div className="mt-1">
                  <Photo src={s.photo} alt={`Ảnh đặt ship ${order.code}`} testId="booking-photo" />
                </div>
              </Row>
            ))}
            {photo && (
              <Row label="Ảnh giao hàng">
                <Photo src={photo} alt={`Ảnh giao hàng ${order.code}`} testId="delivery-photo" />
              </Row>
            )}
            {order.fail_reason && (
              <Row label="Lý do thất bại">
                <span className="text-destructive">{order.fail_reason}</span>
              </Row>
            )}
            {order.status === "ready" && order.return_reason && (
              <Row label="Tài xế trả đơn">
                <Returned order={order} />
              </Row>
            )}
          </dl>
        </Section>

        <Section title="NVKD & hoa hồng">
          <dl className="text-sm">
            <Row label="NVKD phụ trách">
              {owner
                ? `${owner.name} (${owner.ref_code})`
                : "Không có (khách vãng lai)"}
            </Row>
            <Row label="Đơn tính cho">{order.sale?.name ?? "—"}</Row>
            <Row label="Người tạo đơn">
              {creatorLabel}
            </Row>
            <Row label="% hoa hồng">
              {owner?.commission_pct != null ? `${owner.commission_pct}%` : "—"}
            </Row>
            <Row label="Hoa hồng đơn này">
              {commission != null ? (
                formatVnd(commission)
              ) : (
                <span className="text-muted-foreground">
                  Chỉ tính khi đơn đã giao
                </span>
              )}
            </Row>
          </dl>
        </Section>
      </div>

      <div className="mt-4 grid gap-4">
        {office && <PaymentPanel order={order} settle={can(viewer.role, "payments.settle")} />}
        {office && <ShippingInfo order={order} editable={edit} />}
        <Section title="Hàng hóa & giá">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sản phẩm</TableHead>
                <TableHead className="text-right">Kg</TableHead>
                <TableHead className="text-right">Giá/kg</TableHead>
                <TableHead className="text-right">Thành tiền</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {order.items.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>
                    {lineLabel(
                      i.products?.name ?? "?",
                      i.pack_name,
                      i.pack_qty,
                      i.qty_kg,
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatKg(i.qty_kg)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatVnd(i.price_per_kg)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatVnd(i.line_total)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Tiền hàng</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatKg(kg)}
                </TableCell>
                <TableCell />
                <TableCell className="text-right tabular-nums">
                  {formatVnd(goods)}
                </TableCell>
              </TableRow>
              {order.discount_pct > 0 && (
                <TableRow>
                  <TableCell colSpan={3}>Chiết khấu {order.discount_pct}%</TableCell>
                  <TableCell className="text-right tabular-nums">−{formatVnd(goods - order.total)}</TableCell>
                </TableRow>
              )}
              {order.ship_charge > 0 && (
                <TableRow>
                  <TableCell colSpan={3}>Phí ship thu khách</TableCell>
                  <TableCell className="text-right tabular-nums">{formatVnd(order.ship_charge)}</TableCell>
                </TableRow>
              )}
              {(order.discount_pct > 0 || order.ship_charge > 0) && (
                <TableRow>
                  <TableCell colSpan={3} className="font-semibold">Khách trả</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatVnd(amountDue(order))}</TableCell>
                </TableRow>
              )}
            </TableFooter>
          </Table>
          {office && (
            <OrderCharges
              order={order}
              customerDiscount={order.customers?.discount_pct ?? 0}
              discount={can(viewer.role, "customers.discount")}
              ship={can(viewer.role, "orders.ship_charge")}
            />
          )}
        </Section>

        <div className={office ? "grid gap-4 lg:grid-cols-2" : "grid gap-4"}>
          <Section title="Tiến trình">
            <ol className="space-y-3 text-sm">
              {timeline.map((t) => (
                <li key={t.label} className="flex gap-3">
                  <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${t.at || t.done ? "bg-primary" : "bg-border"}`}
                  />
                  <div>
                    <div className="font-medium">
                      {t.label}{" "}
                      {t.at && (
                        <span className="font-normal text-muted-foreground">
                          · {t.at}
                        </span>
                      )}
                    </div>
                    {t.note && (
                      <div className="text-muted-foreground">{t.note}</div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          {office && (
            <Section title={`Hàng đặt xưởng ngày ${order.production_date}`}>
              {jobs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Chưa gửi đơn cho xưởng ngày này.
                </p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {jobs.map((j) => (
                    <li
                      key={j.id}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <span className="font-medium">#{j.id}</span>{" "}
                      {j.products?.name} · {formatKg(j.qty_kg)} ·{" "}
                      {j.factories?.name}
                      <JobBadge status={j.status} />
                      {j.received_kg != null && (
                        <span className="text-muted-foreground">
                          Thực nhận {formatKg(j.received_kg)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Số kg gộp theo sản phẩm của cả ngày, gồm cả hàng của đơn khác.
              </p>
            </Section>
          )}
        </div>

        <Section title="Đơn khác của khách này">
          <Table>
            <TableBody>
              {history.map((h) => (
                <TableRow
                  key={h.code}
                  className={h.code === order.code ? "bg-muted/60" : undefined}
                >
                  <TableCell>
                    {h.code === order.code ? (
                      <b>{h.code}</b>
                    ) : (
                      <Link
                        href={`${base}/${h.code}`}
                        className="text-primary hover:underline"
                      >
                        {h.code}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell>{h.production_date}</TableCell>
                  <TableCell>
                    <OrderBadge status={h.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatVnd(amountDue(h))}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {h.payment_status === "paid" ? "Đã trả" : "Chưa trả"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      </div>
    </>
  );
}

function Photo({ src, alt, testId }: { src: string; alt: string; testId: string }) {
  return (
    <a href={src} target="_blank" rel="noreferrer" className="inline-block" data-testid={testId}>
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
      <img src={src} alt={alt} className="max-h-48 rounded-md border object-contain" />
      <span className="mt-1 block text-primary">Xem ảnh gốc</span>
    </a>
  );
}
