import { deliveryArea } from "@noodle/core/domain/destination";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { PageTitle } from "@/components/page-title";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { formatKg } from "@noodle/core/domain/money";
import { formatMonth, parseIsoDate } from "@noodle/core/domain/time";
import { deliveredInMonth, orderKg } from "@noodle/core/driver-stats";
import { deliveryPhotoUrl } from "@noodle/core/files";
import { today } from "@noodle/core/period";

const when = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** The driver's own delivered orders of the month, newest first. */
export default async function DriverMonthPage({ searchParams }: PageProps<"/driver/month">) {
  const me = await requireRole("driver");
  const raw = (await searchParams).month;
  const month = (typeof raw === "string" && parseIsoDate(`${raw}-01`)?.slice(0, 7)) || today().slice(0, 7);
  const delivered = await deliveredInMonth(month, me.id);
  const kg = delivered.reduce((s, o) => s + orderKg(o), 0);

  return (
    <>
      <PageTitle>Đơn đã giao tháng {formatMonth(month)}</PageTitle>
      <AutoSubmitForm action="/driver/month" className="mb-4">
        <Input type="month" name="month" defaultValue={month} aria-label="Chọn tháng" className="w-auto" />
      </AutoSubmitForm>

      <Card size="sm">
        <CardContent>
          {delivered.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có đơn giao trong tháng này.</p>
          ) : (
            <Table data-testid="driver-month">
              <TableHeader>
                <TableRow>
                  <TableHead>Giao lúc</TableHead>
                  <TableHead>Mã đơn</TableHead>
                  <TableHead>Khách hàng</TableHead>
                  <TableHead>Khu vực</TableHead>
                  <TableHead className="text-right">Kg</TableHead>
                  <TableHead>Ảnh</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {delivered.map((o) => (
                  <TableRow key={o.code}>
                    <TableCell className="tabular-nums">{when.format(new Date(o.delivered_at!))}</TableCell>
                    <TableCell className="font-medium">{o.code}</TableCell>
                    <TableCell>{o.customers?.name}</TableCell>
                    <TableCell className="whitespace-normal text-muted-foreground">{deliveryArea(o)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatKg(orderKg(o))}</TableCell>
                    <TableCell>
                      {o.delivery_photo_path ? (
                        <a href={deliveryPhotoUrl(o.delivery_photo_path)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                          Xem ảnh
                        </a>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4}>Tổng · {delivered.length} đơn</TableCell>
                  <TableCell className="text-right tabular-nums">{formatKg(kg)}</TableCell>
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
