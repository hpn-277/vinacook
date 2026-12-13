import { ActionForm } from "@/components/ActionForm";
import { PageTitle } from "@/components/page-title";
import { RunEvidence } from "@/components/RunEvidence";
import { JobBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { formatKg } from "@noodle/core/domain/money";
import { formatPacks } from "@noodle/core/domain/production-run";
import { FACTORY_JOB_STEP } from "@noodle/core/domain/status";
import { today } from "@noodle/core/period";
import { factoryDays } from "@noodle/core/queries/factory";
import type { ProductionRun, RunLine } from "@noodle/core/queries/production-runs";
import { DeliverDialog } from "./DeliverDialog";
import { formatDate } from "@noodle/core/domain/time";

const STATUS_NOTE: Partial<Record<ProductionRun["status"], string>> = {
  shipping: "Đã báo giao hàng. Chờ công ty nhận hàng.",
  received: "Công ty đã nhận hàng.",
  completed: "Lô sản xuất đã hoàn tất.",
};

/** The run's next factory step: NHẬN SẢN XUẤT, then ĐÃ GIAO with a photo, then the invoice. */
function RunSteps({ run }: { run: ProductionRun }) {
  return (
    <div className="mt-3 space-y-3 border-t pt-3">
      {run.status === "sent" && (
        <ActionForm action="acceptFactoryDay" confirm={`Nhận sản xuất ngày ${formatDate(run.date)}?`}>
          <input type="hidden" name="date" value={run.date} />
          <Button className="h-12 w-full text-base font-bold sm:w-auto" data-testid={`factory-accept-${run.date}`}>
            {FACTORY_JOB_STEP.sent.label}
          </Button>
        </ActionForm>
      )}
      {run.status === "producing" && <DeliverDialog date={run.date} />}
      {STATUS_NOTE[run.status] && (
        <p className="text-sm text-muted-foreground" data-testid={`factory-step-done-${run.date}`}>
          {STATUS_NOTE[run.status]}
        </p>
      )}
      <RunEvidence run={run} canUpload canDelete={false} today={today()} />
    </div>
  );
}

function DayTable({ rows, draft }: { rows: RunLine[]; draft: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Sản phẩm / quy cách</TableHead>
          <TableHead className="text-right">Kg</TableHead>
          <TableHead>Trạng thái</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.key} data-job-id={draft ? undefined : r.key}>
            <TableCell>
              <div className="font-medium">{r.product}</div>
              {r.packs.length > 0 && (
                <div className="text-xs text-muted-foreground" data-testid="pack-totals">
                  {formatPacks(r.packs)}
                </div>
              )}
            </TableCell>
            <TableCell className="text-right align-top tabular-nums">{formatKg(r.kg)}</TableCell>
            <TableCell className="align-top">{r.status ? <JobBadge status={r.status} /> : <Badge variant="outline">Dự kiến</Badge>}</TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>Tổng</TableCell>
          <TableCell className="text-right tabular-nums">{formatKg(rows.reduce((s, r) => s + r.kg, 0))}</TableCell>
          <TableCell />
        </TableRow>
      </TableFooter>
    </Table>
  );
}

export default async function FactoryPage() {
  const me = await requireRole("factory");
  const days = await factoryDays(me.factory_id!);

  return (
    <>
      <PageTitle>Đơn đặt hàng</PageTitle>
      <p className="mb-4 text-sm text-muted-foreground">
        Tổng số cần sản xuất theo sản phẩm và quy cách, cộng từ mọi đơn. Trước khi công ty gửi đơn, đây là số dự kiến; sau khi gửi, bấm NHẬN SẢN XUẤT, giao hàng
        xong bấm ĐÃ GIAO kèm ảnh, rồi tải hoá đơn đầu vào.
      </p>
      <div className="space-y-4">
        {days.map(({ closed: isClosed, rows, run, ...d }) => (
          <Card key={d.date} size="sm" data-factory-day={d.date}>
            <CardHeader>
              <CardTitle>
                <h2 className="flex flex-wrap items-center gap-2">
                  {d.label} <span className="font-normal text-muted-foreground">· {formatDate(d.date)}</span>
                  {run ? <JobBadge status={run.status} /> : isClosed ? <Badge variant="secondary">Đã gửi</Badge> : <Badge variant="outline">Dự kiến (chưa gửi)</Badge>}
                </h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">{isClosed ? "Xưởng không có đơn ngày này." : "Chưa có đơn."}</p>
              ) : (
                <>
                  <DayTable rows={rows} draft={!isClosed} />
                  {run && <RunSteps run={run} />}
                  {!isClosed && <p className="mt-2 text-xs text-muted-foreground">Số dự kiến có thể thay đổi đến khi công ty gửi đơn.</p>}
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
