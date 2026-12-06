import Link from "next/link";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ReportPeriod } from "@noodle/core/domain/kpi";

/** "Theo tháng" / "Theo ngày" switch plus the matching picker; the page reads `?month=` or `?date=`. */
export function ReportPeriodPicker({ action, period }: { action: string; period: ReportPeriod }) {
  const month = period.kind === "month" ? period.month : period.date.slice(0, 7);
  const date = period.kind === "day" ? period.date : `${period.month}-01`;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Button variant={period.kind === "month" ? "default" : "outline"} size="sm" asChild>
        <Link href={`${action}?month=${month}`}>Theo tháng</Link>
      </Button>
      <Button variant={period.kind === "day" ? "default" : "outline"} size="sm" asChild>
        <Link href={`${action}?date=${date}`}>Theo ngày</Link>
      </Button>
      <AutoSubmitForm action={action}>
        {period.kind === "month" ? (
          <Input type="month" name="month" defaultValue={month} aria-label="Chọn tháng" className="w-auto" />
        ) : (
          <Input type="date" name="date" defaultValue={date} aria-label="Chọn ngày" className="w-auto" />
        )}
      </AutoSubmitForm>
    </div>
  );
}
