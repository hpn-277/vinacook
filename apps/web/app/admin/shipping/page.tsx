import Link from "next/link";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireCan } from "@/lib/auth";
import { unwrap } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { deliveryPhotoUrl } from "@noodle/core/files";
import { formatVnd } from "@noodle/core/domain/money";
import {
  carrierName,
  SHIP_CARRIER_LABEL,
  SHIP_CARRIERS,
  SHIP_FAIL_REASON_LABEL,
  SHIP_FAIL_REASONS,
  SHIP_STATUS_LABEL,
  shippingReport,
} from "@noodle/core/domain/shipping";
import { localDate, parseIsoDate, type IsoDate } from "@noodle/core/domain/time";
import { monthRange, today } from "@noodle/core/period";

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const time = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", timeStyle: "short" });

/** What outside carriers cost per day and per month; a booking counts on the day it was booked. */
export default async function ShippingReportPage({ searchParams }: PageProps<"/admin/shipping">) {
  await requireCan("reports.view");
  const params = await searchParams;
  const pickedDay = typeof params.day === "string" ? parseIsoDate(params.day) : null;
  const rawMonth = typeof params.month === "string" ? params.month : null;
  const month = pickedDay?.slice(0, 7) ?? ((rawMonth && parseIsoDate(`${rawMonth}-01`)?.slice(0, 7)) || today().slice(0, 7));
  const { from, to } = monthRange(`${month}-01` as IsoDate);
  const rows = unwrap(
    await db()
      .from("external_shipments")
      .select(
        "id, booked_at, carrier, carrier_other, fee, status, fail_reason, fail_note, shipper_name, shipper_phone, booking_photo_path, orders(code), booker:staff!external_shipments_booked_by_fkey(name)",
      )
      .gte("booked_at", from)
      .lt("booked_at", to)
      .order("booked_at"),
  );
  const report = shippingReport(rows);
  const day = pickedDay ?? (today().startsWith(month) ? today() : null);
  const dayTotals = day ? report.days.get(day) : undefined;
  const dayRows = day ? rows.filter((r) => localDate(new Date(r.booked_at)) === day) : [];
  const activeDays = report.days.size;

  const tiles = [
    { label: day ? `Ngày ${day}` : "Ngày", value: formatVnd(dayTotals?.fee ?? 0), note: `${dayTotals?.count ?? 0} đơn ship ngoài` },
    { label: "Phí ship tháng", value: formatVnd(report.total.fee), note: `${report.total.count} đơn ship ngoài` },
    { label: "Trung bình/ngày", value: formatVnd(activeDays ? Math.round(report.total.fee / activeDays) : 0), note: `${activeDays} ngày có ship ngoài` },
    { label: "Giao thất bại", value: String(report.total.failed), note: `${report.total.delivered} thành công · ${report.total.booked} đang giao`, warn: report.total.failed > 0 },
  ];

  return (
    <>
      <PageTitle>Ship ngoài tháng {month}</PageTitle>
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
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} size="sm">
            <CardContent className="flex flex-col gap-1">
              <span className="text-sm text-muted-foreground">{t.label}</span>
              <span className="text-xl font-bold tabular-nums sm:text-2xl" data-testid={`ship-${t.label}`}>
                {t.value}
              </span>
              <span className={t.warn ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{t.note}</span>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle>
              <h2>Theo hãng ship</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Hãng</TableHead>
                  <TableHead className="text-right">Số đơn</TableHead>
                  <TableHead className="text-right">Thất bại</TableHead>
                  <TableHead className="text-right">Phí ship</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {SHIP_CARRIERS.map((c) => (
                  <TableRow key={c} data-carrier={c}>
                    <TableCell>{SHIP_CARRIER_LABEL[c]}</TableCell>
                    <TableCell className="text-right tabular-nums">{report.carriers[c].count}</TableCell>
                    <TableCell className="text-right tabular-nums">{report.carriers[c].failed}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatVnd(report.carriers[c].fee)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>
              <h2>Lý do giao thất bại</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableBody>
                {SHIP_FAIL_REASONS.map((r) => (
                  <TableRow key={r}>
                    <TableCell>{SHIP_FAIL_REASON_LABEL[r]}</TableCell>
                    <TableCell className="text-right tabular-nums">{report.failReasons[r]}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card size="sm" className="mb-4">
        <CardHeader>
          <CardTitle>
            <h2>Theo ngày</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {report.days.size === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có đơn ship ngoài trong tháng này.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ngày</TableHead>
                  <TableHead className="text-right">Số đơn</TableHead>
                  <TableHead className="text-right">Thành công</TableHead>
                  <TableHead className="text-right">Thất bại</TableHead>
                  <TableHead className="text-right">Đang giao</TableHead>
                  <TableHead className="text-right">Phí ship</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...report.days].reverse().map(([d, t]) => (
                  <TableRow key={d} className={`relative ${d === day ? "bg-muted/60" : ""}`} data-ship-day={d}>
                    <TableCell>
                      <Link href={`/admin/shipping?day=${d}`} className="font-medium text-primary after:absolute after:inset-0 hover:underline">
                        {d}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{t.count}</TableCell>
                    <TableCell className="text-right tabular-nums">{t.delivered}</TableCell>
                    <TableCell className={`text-right tabular-nums ${t.failed ? "text-destructive" : ""}`}>{t.failed}</TableCell>
                    <TableCell className="text-right tabular-nums">{t.booked}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatVnd(t.fee)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell>Tổng</TableCell>
                  <TableCell className="text-right tabular-nums">{report.total.count}</TableCell>
                  <TableCell className="text-right tabular-nums">{report.total.delivered}</TableCell>
                  <TableCell className="text-right tabular-nums">{report.total.failed}</TableCell>
                  <TableCell className="text-right tabular-nums">{report.total.booked}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatVnd(report.total.fee)}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>

      {day && (
        <Card size="sm">
          <CardHeader>
            <CardTitle>
              <h2>Đơn ship ngoài ngày {day}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {dayRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">Không có đơn ship ngoài ngày này.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Giờ đặt</TableHead>
                    <TableHead>Đơn</TableHead>
                    <TableHead>Hãng · shipper</TableHead>
                    <TableHead>Kết quả</TableHead>
                    <TableHead className="text-right">Phí ship</TableHead>
                    <TableHead>Ảnh</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dayRows.map((r) => (
                    <TableRow key={r.id} data-shipment-id={r.id}>
                      <TableCell className="tabular-nums">
                        {time.format(new Date(r.booked_at))}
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
                      <TableCell className="max-w-56 whitespace-normal">
                        <span className={r.status === "failed" ? "text-destructive" : undefined}>{SHIP_STATUS_LABEL[r.status]}</span>
                        {r.fail_reason && (
                          <div className="text-xs text-muted-foreground">
                            {SHIP_FAIL_REASON_LABEL[r.fail_reason]}
                            {r.fail_note && `: ${r.fail_note}`}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatVnd(r.fee)}</TableCell>
                      <TableCell>
                        <a href={deliveryPhotoUrl(r.booking_photo_path)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                          Ảnh đặt ship
                        </a>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
