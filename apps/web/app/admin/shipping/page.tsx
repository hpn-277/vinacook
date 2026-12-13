import Link from "next/link";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireCan } from "@/lib/auth";
import { unwrap } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { deliveryPhotoUrl } from "@noodle/core/files";
import { formatVnd } from "@noodle/core/domain/money";
import { carrierName, SHIP_FAIL_REASON_LABEL, SHIP_STATUS_LABEL } from "@noodle/core/domain/shipping";
import { parseIsoDate, type IsoDate, formatMonth } from "@noodle/core/domain/time";
import { monthRange, today } from "@noodle/core/period";

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const when = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Every outside-carrier trip booked in the month, with its cost and, when it failed, why. */
export default async function ShippingReportPage({ searchParams }: PageProps<"/admin/shipping">) {
  await requireCan("reports.view");
  const raw = (await searchParams).month;
  const month = (typeof raw === "string" && parseIsoDate(`${raw}-01`)?.slice(0, 7)) || today().slice(0, 7);
  const { from, to } = monthRange(`${month}-01` as IsoDate);
  const rows = unwrap(
    await db()
      .from("external_shipments")
      .select(
        "id, booked_at, carrier, carrier_other, fee, status, fail_reason, fail_note, shipper_name, shipper_phone, booking_photo_path, orders(code, delivery_photo_path), booker:staff!external_shipments_booked_by_fkey(name)",
      )
      .gte("booked_at", from)
      .lt("booked_at", to)
      .order("booked_at", { ascending: false }),
  );
  const fee = rows.reduce((s, r) => s + r.fee, 0);
  const failed = rows.filter((r) => r.status === "failed").length;

  return (
    <>
      <PageTitle>Ship ngoài tháng {formatMonth(month)}</PageTitle>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" asChild>
          <Link href={`/admin/shipping?month=${shiftMonth(month, -1)}`} aria-label="Tháng trước">
            ‹
          </Link>
        </Button>
        <AutoSubmitForm action="/admin/shipping">
          <Input type="month" name="month" defaultValue={month} aria-label="Chọn tháng" className="w-auto" />
        </AutoSubmitForm>
        <Button variant="outline" asChild>
          <Link href={`/admin/shipping?month=${shiftMonth(month, 1)}`} aria-label="Tháng sau">
            ›
          </Link>
        </Button>
        <span className="ml-auto text-sm" data-testid="ship-summary">
          <b className="tabular-nums">{rows.length}</b> chuyến · <b className="tabular-nums">{formatVnd(fee)}</b>
          {failed > 0 && <span className="text-destructive"> · {failed} thất bại</span>}
        </span>
      </div>

      <Card size="sm">
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có chuyến ship ngoài trong tháng này.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ngày đặt</TableHead>
                  <TableHead>Đơn</TableHead>
                  <TableHead>Hãng · shipper</TableHead>
                  <TableHead>Kết quả</TableHead>
                  <TableHead>Lý do thất bại</TableHead>
                  <TableHead className="text-right">Phí ship</TableHead>
                  <TableHead>Ảnh đặt</TableHead>
                  <TableHead>Ảnh giao</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} data-shipment-id={r.id}>
                    <TableCell className="tabular-nums">
                      {when.format(new Date(r.booked_at))}
                      {r.booker && <div className="text-xs text-muted-foreground">{r.booker.name}</div>}
                    </TableCell>
                    <TableCell>
                      {r.orders && (
                        <Link href={`/admin/orders/${r.orders.code}`} className="font-medium text-primary hover:underline">
                          {r.orders.code}
                        </Link>
                      )}
                    </TableCell>
                    <TableCell>
                      {carrierName(r.carrier, r.carrier_other)}
                      {(r.shipper_name || r.shipper_phone) && (
                        <div className="text-xs text-muted-foreground">{[r.shipper_name, r.shipper_phone].filter(Boolean).join(" · ")}</div>
                      )}
                    </TableCell>
                    <TableCell className={r.status === "failed" ? "text-destructive" : undefined}>{SHIP_STATUS_LABEL[r.status]}</TableCell>
                    <TableCell className="max-w-56 whitespace-normal">
                      {r.fail_reason ? `${SHIP_FAIL_REASON_LABEL[r.fail_reason]}${r.fail_note ? `: ${r.fail_note}` : ""}` : ""}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatVnd(r.fee)}</TableCell>
                    <TableCell>
                      <a href={deliveryPhotoUrl(r.booking_photo_path)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        Ảnh đặt ship
                      </a>
                    </TableCell>
                    <TableCell>
                      {r.status === "delivered" && r.orders?.delivery_photo_path && (
                        <a href={deliveryPhotoUrl(r.orders.delivery_photo_path)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                          Ảnh giao hàng
                        </a>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={5}>Tổng · {rows.length} chuyến</TableCell>
                  <TableCell className="text-right tabular-nums">{formatVnd(fee)}</TableCell>
                  <TableCell colSpan={2} />
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
