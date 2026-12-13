import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { xlsx } from "../xlsx";
import { buildReport, type ReportOrder } from "./report";
import { invoiceSheet, reportSheets } from "./report-sheets";
import type { IsoDate } from "./time";

const d = (s: string) => s as IsoDate;

const base: ReportOrder = {
  code: "VC-0001",
  createdAt: "2026-12-04T18:00:00Z",
  deliveryDate: d("2026-12-05"),
  status: "delivered",
  statusLabel: "Đã giao",
  customer: "Quán Phở Hùng & Con <Q5>",
  phone: "0901234567",
  address: "12 Trần Hưng Đạo, Phường Chợ Quán, TP. Hồ Chí Minh",
  sale: "Nguyễn Văn A",
  creator: "NVKD tạo · Nguyễn Văn A",
  driver: "Tài xế 1",
  shipments: [],
  paid: true,
  paidOn: d("2026-12-06"),
  invoice: null,
  total: 1_240_500,
  discountPct: 0,
  shipCharge: 0,
  note: null,
  cancelledBy: null,
  items: [
    { product: "Bún tươi", pack: "Cây 5 kg", qty: 2, kg: 10, pricePerKg: 32_000, total: 320_000 },
    { product: "Phở tươi", pack: "Kg", qty: 1, kg: 28.75, pricePerKg: 32_017, total: 920_500 },
  ],
};
const cancelled: ReportOrder = {
  ...base,
  code: "VC-0002",
  status: "cancelled",
  statusLabel: "Đã hủy",
  cancelledBy: "Khách hàng",
  shipments: [{ bookedOn: d("2026-12-05"), carrier: "Xanh SM", status: "Giao thất bại", fee: 35_000 }],
};
const report = buildReport({ from: d("2026-12-01"), to: d("2026-12-31"), basis: "delivery" }, [base, cancelled], [
  { invoiceDate: d("2026-12-03"), kind: "Hoá đơn đầu vào", party: "Chu Hải", productionDate: d("2026-12-02"), amount: 500_000, note: null },
]);

describe("reportSheets", () => {
  const sheets = reportSheets(report);
  const byName = Object.fromEntries(sheets.map((s) => [s.name, s]));

  it("has one row per order, per item of a live order, per product, per cost", () => {
    expect(sheets.map((s) => s.name)).toEqual(["Đơn hàng", "Chi tiết hàng", "Theo sản phẩm", "Chi phí", "Tổng hợp"]);
    expect(byName["Đơn hàng"].rows.map((r) => r[0])).toEqual(["VC-0001", "VC-0002"]);
    expect(byName["Chi tiết hàng"].rows).toHaveLength(2);
    expect(byName["Theo sản phẩm"].rows).toHaveLength(2);
    expect(byName["Chi phí"].rows).toEqual([
      ["Ship ngoài", "2026-12-05", "VC-0002", null, "Xanh SM · Giao thất bại", 35_000],
      ["Hoá đơn đầu vào", "2026-12-03", null, "Chu Hải", "Lô 02/12/2026", 500_000],
    ]);
  });

  it("writes the order date in Vietnam time, the canceller, and KHÁCH LẺ for orders without an invoice", () => {
    const [live, gone] = byName["Đơn hàng"].rows;
    const cols = byName["Đơn hàng"].columns.map((c) => c.header);
    const at = (row: readonly unknown[], header: string) => row[cols.indexOf(header)];
    expect(at(live, "Ngày đặt")).toBe("2026-12-05");
    expect(at(live, "Hoá đơn")).toBe("KHÁCH LẺ");
    expect(at(live, "Người huỷ")).toBeNull();
    expect(at(gone, "Người huỷ")).toBe("Khách hàng");
    expect(at(gone, "Phí ship ngoài")).toBe(35_000);
  });

  it("names the goods of each order, and the buyer on each item line, for filing output invoices", () => {
    const cols = byName["Đơn hàng"].columns.map((c) => c.header);
    const [live] = byName["Đơn hàng"].rows;
    expect(live[cols.indexOf("Hàng hoá")]).toBe("Bún tươi Cây 5 kg × 2 (10 kg); Phở tươi Kg × 1 (28,75 kg)");
    expect(live[cols.indexOf("Tổng kg")]).toBe(38.75);
    expect(byName["Chi tiết hàng"].rows[0]).toEqual(["VC-0001", "2026-12-05", "Quán Phở Hùng & Con <Q5>", "KHÁCH LẺ", null, "Bún tươi", "Cây 5 kg", 2, 10, 32_000, 320_000]);
  });

  it("totals in Tổng hợp leave the cancelled order out but keep its ship fee", () => {
    const rows = byName["Tổng hợp"].rows;
    expect(rows.find((r) => String(r[0]).startsWith("Tổng đơn hàng"))).toEqual(["Tổng đơn hàng (không gồm đơn huỷ)", 1, 38.75, 1_240_500]);
    expect(rows.find((r) => r[0] === "Phí ship ngoài")).toEqual(["Phí ship ngoài", 1, null, 35_000]);
    expect(rows.find((r) => String(r[0]).startsWith("Lợi nhuận gộp"))?.[3]).toBe(1_240_500 - 35_000 - 500_000);
  });

  it("lists input invoices on their own sheet", () => {
    const sheet = invoiceSheet([{ kind: "bang_ke_02", invoiceDate: "2026-12-03", supplierName: "Cô Ba", factoryName: null, productionDate: null, amount: null, note: null, uploadedBy: "Kế toán" }]);
    expect(sheet.rows).toEqual([["2026-12-03", "Bảng kê 02", "Cô Ba", null, null, null, null, "Kế toán"]]);
  });
});

describe("xlsx", () => {
  const files = unzipSync(xlsx(reportSheets(report)));
  const read = (path: string) => strFromU8(files[path]);

  it("packages every sheet with its name", () => {
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["[Content_Types].xml", "xl/workbook.xml", "xl/styles.xml", "xl/worksheets/sheet5.xml"]));
    expect(read("xl/workbook.xml")).toContain('<sheet name="Chi tiết hàng" sheetId="2" r:id="rId2"/>');
  });

  it("writes numbers and dates as numeric cells, text escaped and intact, header frozen", () => {
    const orders = read("xl/worksheets/sheet1.xml");
    expect(orders).toContain('<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>');
    expect(orders).toContain('<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Mã đơn</t></is></c>');
    expect(orders).toContain('<c r="C2" s="4"><v>46361</v></c>');
    expect(orders).toContain('<c r="T2" s="2"><v>1240500</v></c>');
    expect(orders).toContain("Quán Phở Hùng &amp; Con &lt;Q5&gt;");
    expect(read("xl/worksheets/sheet2.xml")).toContain('<c r="I3" s="3"><v>28.75</v></c>');
  });
});
