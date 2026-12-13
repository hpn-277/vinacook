import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { FactoryDialog } from "@/components/admin/FactoryDialog";
import { PageTitle } from "@/components/page-title";
import { RunEvidence } from "@/components/RunEvidence";
import { JobBadge } from "@/components/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireCan } from "@/lib/auth";
import { db } from "@noodle/core/db";
import { canDeleteInvoice, invoiceAccess } from "@noodle/core/domain/purchase-invoice";
import { can } from "@noodle/core/permissions";
import { formatKg } from "@noodle/core/domain/money";
import { goodsReceived } from "@noodle/core/domain/status";
import { addDays, parseIsoDate, type IsoDate, formatDate } from "@noodle/core/domain/time";
import { jobKg, jobsInMonth, nextMonth } from "@noodle/core/factory-stats";
import { today } from "@noodle/core/period";
import { productionRuns } from "@noodle/core/queries/production-runs";


export default async function FactoryMonthPage({ params, searchParams }: PageProps<"/admin/factories/[factoryId]">) {
  const me = await requireCan("production.view");
  const factoryId = Number((await params).factoryId);
  const raw = (await searchParams).month;
  const month = (typeof raw === "string" && parseIsoDate(`${raw}-01`)?.slice(0, 7)) || today().slice(0, 7);
  if (!Number.isInteger(factoryId)) notFound();
  const { data: factory } = await db().from("factories").select("id, name, address, phone, active").eq("id", factoryId).maybeSingle();
  if (!factory) notFound();

  const [jobs, runs] = await Promise.all([
    jobsInMonth(month, factoryId),
    productionRuns({ factoryId, from: `${month}-01`, to: addDays(`${nextMonth(month)}-01` as IsoDate, -1) }),
  ]);
  const days = [...Map.groupBy(jobs, (j) => j.date)];
  const produced = jobs.filter((j) => goodsReceived(j.status)).reduce((s, j) => s + jobKg(j), 0);

  return (
    <>
      <Link href="/admin/factories" className="mb-3 inline-block text-sm text-muted-foreground hover:text-foreground">
        ‹ Xưởng sản xuất
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3 [&_h1]:mb-0">
        <PageTitle>
          {factory.name}{" "}
          <span className="text-base font-normal text-muted-foreground">
            {[factory.address, factory.phone, !factory.active && "Ngừng hoạt động"].filter(Boolean).join(" · ")}
          </span>
        </PageTitle>
        {can(me.role, "catalog.manage") && <FactoryDialog factory={factory} />}
      </div>
      <AutoSubmitForm action={`/admin/factories/${factoryId}`} className="mb-4">
        <Input type="month" name="month" defaultValue={month} aria-label="Chọn tháng" className="w-auto" />
      </AutoSubmitForm>

      <div className="mb-4 grid gap-4">
        <Card size="sm">
          <CardHeader>
            <CardTitle>
              <h2>Lô sản xuất · ảnh giao hàng và hoá đơn đầu vào</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {runs.length === 0 ? (
              <p className="text-sm text-muted-foreground">Không có lô sản xuất trong tháng.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ngày</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Chứng từ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((r) => (
                    <TableRow key={r.date} data-run={r.date}>
                      <TableCell className="align-top tabular-nums">{formatDate(r.date)}</TableCell>
                      <TableCell className="align-top">
                        <JobBadge status={r.status} />
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <RunEvidence run={r} canUpload={invoiceAccess(me, factoryId)} canDelete={canDeleteInvoice(me)} today={today()} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4">
        <Card size="sm">
          <CardHeader>
            <CardTitle>
              <h2>Lịch sử sản xuất theo ngày</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {jobs.length === 0 ? (
              <p className="text-sm text-muted-foreground">Không có đơn trong tháng.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ngày / Sản phẩm</TableHead>
                    <TableHead className="text-right">Kế hoạch</TableHead>
                    <TableHead className="text-right">Thực nhận</TableHead>
                    <TableHead>Trạng thái</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {days.map(([d, js]) => {
                    const dayKg = js.reduce((s, j) => s + jobKg(j), 0);
                    return (
                      <Fragment key={d}>
                        <TableRow className="bg-muted/50 font-medium hover:bg-muted/50" data-factory-history-day={d}>
                          <TableCell className="tabular-nums">
                            <Link href={`/admin/production/${d}`} className="hover:underline">
                              {formatDate(d)}
                            </Link>{" "}
                            <span className="font-normal text-muted-foreground">· {js.length} mặt hàng</span>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{formatKg(js.reduce((s, j) => s + j.qty_kg, 0))}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatKg(dayKg)}</TableCell>
                          <TableCell />
                        </TableRow>
                        {js.map((j) => (
                          <TableRow key={j.id}>
                            <TableCell className="pl-6">
                              <span className="text-muted-foreground">#{j.id}</span> {j.products?.name}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground tabular-nums">{formatKg(j.qty_kg)}</TableCell>
                            <TableCell className="text-right text-muted-foreground tabular-nums">{j.received_kg != null ? formatKg(j.received_kg) : "—"}</TableCell>
                            <TableCell>
                              <JobBadge status={j.status} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </Fragment>
                    );
                  })}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>Tổng · {jobs.length} mặt hàng</TableCell>
                    <TableCell className="text-right tabular-nums">{formatKg(jobs.reduce((s, j) => s + j.qty_kg, 0))}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatKg(produced)}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableFooter>
              </Table>
            )}
          </CardContent>
        </Card>

      </div>
    </>
  );
}
