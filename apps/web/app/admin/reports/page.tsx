import { Download } from "lucide-react";
import Link from "next/link";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireCan } from "@/lib/auth";
import { formatKg } from "@noodle/core/domain/money";
import { parseReportRange, quickRanges, REPORT_BASIS_LABEL, type ReportBasis, type ReportRange } from "@noodle/core/domain/report";
import { reportSheets } from "@noodle/core/domain/report-sheets";
import { formatDate, type IsoDate } from "@noodle/core/domain/time";
import { today } from "@noodle/core/period";
import { salesReport } from "@noodle/core/queries/reports";
import type { Cell, ColumnKind, Sheet } from "@noodle/core/xlsx";

const query = (r: ReportRange) => new URLSearchParams({ from: r.from, to: r.to, basis: r.basis }).toString();

/** A long range can hold thousands of lines; the page shows the first ones and the Excel file has them all. */
const PREVIEW_ROWS = 200;
const number = new Intl.NumberFormat("vi-VN");

function show(value: Cell, kind: ColumnKind): string {
  if (value === null) return "";
  if (typeof value === "string") return kind === "date" ? formatDate(value as IsoDate) : value;
  return kind === "kg" ? formatKg(value) : number.format(value);
}

const numeric = (kind: ColumnKind) => (kind === "int" || kind === "kg" ? "text-right tabular-nums" : undefined);

/** One sheet of the export, as the Excel file will have it. */
function SheetTable({ sheet }: { sheet: Sheet }) {
  if (sheet.rows.length === 0) return <p className="text-sm text-muted-foreground">Không có dòng nào.</p>;
  return (
    <>
      <Table data-testid={`report-sheet-${sheet.name}`}>
        <TableHeader>
          <TableRow>
            {sheet.columns.map((c) => (
              <TableHead key={c.header} className={numeric(c.kind)}>
                {c.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sheet.rows.slice(0, PREVIEW_ROWS).map((row, i) => (
            <TableRow key={i}>
              {sheet.columns.map((c, j) => (
                <TableCell key={c.header} className={numeric(c.kind)}>
                  {show(row[j] ?? null, c.kind)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {sheet.rows.length > PREVIEW_ROWS && (
        <p className="mt-2 text-sm text-muted-foreground">
          Đang xem {PREVIEW_ROWS}/{sheet.rows.length} dòng. Tải Excel để có đủ.
        </p>
      )}
    </>
  );
}

/** A date range's Excel export, previewed sheet by sheet before downloading. */
export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireCan("reports.view");
  const now = today();
  const range = parseReportRange(await searchParams, now);
  const sheets = reportSheets(await salesReport(range));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 [&_h1]:mb-0">
        <PageTitle>Báo cáo</PageTitle>
        <Button asChild>
          <a href={`/api/v1/reports/export?${query(range)}`} download data-testid="report-export">
            <Download />
            Tải Excel
          </a>
        </Button>
      </div>

      <div className="my-4 flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {quickRanges(now).map((q) => (
            <Button key={q.label} size="sm" variant={q.from === range.from && q.to === range.to ? "default" : "outline"} asChild>
              <Link href={`/admin/reports?${query({ ...range, from: q.from, to: q.to })}`}>{q.label}</Link>
            </Button>
          ))}
        </div>
        <AutoSubmitForm action="/admin/reports" className="flex flex-wrap items-center gap-2" data-testid="report-range">
          <Input type="date" name="from" defaultValue={range.from} aria-label="Từ ngày" className="w-auto" />
          <span className="text-muted-foreground">đến</span>
          <Input type="date" name="to" defaultValue={range.to} aria-label="Đến ngày" className="w-auto" />
          <NativeSelect name="basis" defaultValue={range.basis} aria-label="Lọc theo" className="w-auto">
            {(Object.keys(REPORT_BASIS_LABEL) as ReportBasis[]).map((b) => (
              <NativeSelectOption key={b} value={b}>
                Theo {REPORT_BASIS_LABEL[b].toLowerCase()}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </AutoSubmitForm>
      </div>

      <Tabs defaultValue={sheets[0].name}>
        <TabsList className="h-auto flex-wrap">
          {sheets.map((sh) => (
            <TabsTrigger key={sh.name} value={sh.name}>
              {sh.name} ({sh.rows.length})
            </TabsTrigger>
          ))}
        </TabsList>
        {sheets.map((sh) => (
          <TabsContent key={sh.name} value={sh.name}>
            <Card size="sm">
              <CardContent>
                <SheetTable sheet={sh} />
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
