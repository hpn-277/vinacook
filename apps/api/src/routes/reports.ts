import { Hono } from "hono";
import { parseReportRange, reportFilename } from "@noodle/core/domain/report";
import { reportSheets } from "@noodle/core/domain/report-sheets";
import { today } from "@noodle/core/period";
import { salesReport } from "@noodle/core/queries/reports";
import { xlsx } from "@noodle/core/xlsx";
import { can, xlsxResponse, type ApiEnv } from "../http";

/** Báo cáo: the Excel export of /admin/reports, same `from`, `to`, `basis` query as the page. */
export const reports = new Hono<ApiEnv>().get("/export", can("reports.view"), async (c) => {
  const range = parseReportRange(c.req.query(), today());
  return xlsxResponse(xlsx(reportSheets(await salesReport(range))), reportFilename(range));
});
