import type { Cell, Column, Sheet } from "../xlsx";
import { WALK_IN } from "./invoice";
import { PURCHASE_INVOICE_KIND_LABEL, type PurchaseInvoiceKind } from "./purchase-invoice";
import { orderedOn, REPORT_BASIS_LABEL, shipFee, type Report } from "./report";
import { formatDate } from "./time";

const col = (header: string, kind: Column["kind"], width?: number): Column => ({ header, kind, width });

const kgText = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
/** "Bún tươi Cây 5 kg × 2 (10 kg); Phở tươi Kg × 1 (28,75 kg)": what an output invoice lists, in one cell. */
const goods = (items: Report["orders"][number]["items"]) => items.map((i) => `${i.product} ${i.pack} × ${i.qty} (${kgText.format(i.kg)} kg)`).join("; ") || null;

/** The Excel export of a report: Đơn hàng, Chi tiết hàng, Theo sản phẩm, Chi phí, Tổng hợp. */
export function reportSheets(r: Report): Sheet[] {
  const live = r.orders.filter((o) => o.status !== "cancelled");
  const { summary: s } = r;
  const shipments = r.orders.flatMap((o) => o.shipments.map((x) => ({ ...x, code: o.code })));

  const orders: Sheet = {
    name: "Đơn hàng",
    columns: [
      col("Mã đơn", "text", 12),
      col("Ngày đặt", "date"),
      col("Ngày giao", "date"),
      col("Trạng thái", "text", 14),
      col("Khách hàng", "text", 24),
      col("SĐT", "text", 13),
      col("Địa chỉ", "text", 48),
      col("NVKD", "text"),
      col("Người tạo", "text", 24),
      col("Tài xế", "text"),
      col("Phí ship ngoài", "int"),
      col("Thanh toán", "text", 12),
      col("Ngày thu", "date"),
      col("Hoá đơn", "text", 30),
      col("MST", "text", 16),
      col("Địa chỉ hoá đơn", "text", 40),
      col("Email hoá đơn", "text", 26),
      col("Hàng hoá", "text", 48),
      col("Tổng kg", "kg"),
      col("Tổng tiền", "int"),
      col("Chiết khấu %", "int", 10),
      col("Phí ship thu khách", "int"),
      col("Khách trả", "int"),
      col("Ghi chú", "text", 30),
      col("Người huỷ", "text"),
    ],
    rows: r.orders.map((o) => [
      o.code,
      orderedOn(o),
      o.deliveryDate,
      o.statusLabel,
      o.customer,
      o.phone,
      o.address,
      o.sale,
      o.creator,
      o.driver,
      o.shipments.length ? shipFee(o) : null,
      o.paid ? "Đã thu" : "Chưa thu",
      o.paidOn,
      o.invoice?.company ?? WALK_IN,
      o.invoice?.taxId ?? null,
      o.invoice?.address ?? null,
      o.invoice?.email ?? null,
      goods(o.items),
      o.items.reduce((sum, i) => sum + i.kg, 0),
      o.total,
      o.discountPct || null,
      o.shipCharge || null,
      o.total + o.shipCharge,
      o.note,
      o.cancelledBy,
    ]),
  };

  const items: Sheet = {
    name: "Chi tiết hàng",
    columns: [
      col("Mã đơn", "text", 12),
      col("Ngày giao", "date"),
      col("Khách hàng", "text", 24),
      col("Hoá đơn", "text", 30),
      col("MST", "text", 16),
      col("Sản phẩm", "text", 28),
      col("Quy cách", "text", 16),
      col("Số lượng", "int", 10),
      col("Kg", "kg"),
      col("Giá/kg", "int"),
      col("Thành tiền", "int"),
    ],
    rows: live.flatMap((o) =>
      o.items.map((i) => [o.code, o.deliveryDate, o.customer, o.invoice?.company ?? WALK_IN, o.invoice?.taxId ?? null, i.product, i.pack, i.qty, i.kg, i.pricePerKg, i.total]),
    ),
  };

  const products: Sheet = {
    name: "Theo sản phẩm",
    columns: [col("Sản phẩm", "text", 28), col("Quy cách", "text", 16), col("Số lượng", "int", 10), col("Kg", "kg"), col("Doanh thu", "int", 16)],
    rows: r.byProduct.map((p) => [p.product, p.pack, p.qty, p.kg, p.revenue]),
  };

  const costs: Sheet = {
    name: "Chi phí",
    columns: [col("Loại", "text", 18), col("Ngày", "date"), col("Mã đơn", "text", 12), col("Xưởng / nhà cung cấp", "text", 26), col("Chi tiết", "text", 36), col("Số tiền", "int", 16)],
    rows: [
      ...shipments.map((x): Cell[] => ["Ship ngoài", x.bookedOn, x.code, null, `${x.carrier} · ${x.status}`, x.fee]),
      ...r.purchases.map((p): Cell[] => [
        p.kind,
        p.invoiceDate,
        null,
        p.party,
        [p.productionDate && `Lô ${formatDate(p.productionDate)}`, p.note].filter(Boolean).join(" · ") || null,
        p.amount,
      ]),
    ],
  };

  const line = (label: string, orders: number | null, kg: number | null, money: number | null): Cell[] => [label, orders, kg, money];
  const summary: Sheet = {
    name: "Tổng hợp",
    columns: [col("Chỉ tiêu", "text", 48), col("Số đơn", "int", 10), col("Kg", "kg"), col("Số tiền", "int", 16)],
    rows: [
      [`Kỳ báo cáo: ${formatDate(r.range.from)} - ${formatDate(r.range.to)} (theo ${REPORT_BASIS_LABEL[r.range.basis].toLowerCase()})`],
      line("Tổng đơn hàng (không gồm đơn huỷ)", s.orders, s.kg, s.revenue),
      line("Đơn đã huỷ", s.cancelled, null, null),
      line("Đã thu", live.filter((o) => o.paid).length, null, s.collected),
      line("Chưa thu", live.filter((o) => !o.paid).length, null, s.uncollected),
      line("Phí ship ngoài", shipments.length, null, s.shipFees),
      line(`Hoá đơn đầu vào${s.unpricedPurchases ? ` (${s.unpricedPurchases} chưa có số tiền)` : ""}`, r.purchases.length, null, s.purchases),
      line("Lợi nhuận gộp (ước tính) = doanh thu - ship ngoài - hoá đơn đầu vào", null, null, s.margin),
      ...r.byInvoice.map((t) => line(`Hoá đơn: ${t.key}`, t.orders, t.kg, t.revenue)),
      ...r.byMethod.map((t) => line(`Giao hàng: ${t.key}`, t.orders, t.kg, t.revenue)),
      ...r.bySale.map((t) => line(`NVKD: ${t.key}`, t.orders, t.kg, t.revenue)),
    ],
  };

  return [orders, items, products, costs, summary];
}

type InvoiceListRow = {
  kind: PurchaseInvoiceKind;
  invoiceDate: string;
  supplierName: string | null;
  factoryName: string | null;
  productionDate: string | null;
  amount: number | null;
  note: string | null;
  uploadedBy: string;
};

/** The /admin/invoices list as one sheet. */
export function invoiceSheet(rows: readonly InvoiceListRow[]): Sheet {
  return {
    name: "Hoá đơn đầu vào",
    columns: [col("Ngày hoá đơn", "date", 14), col("Loại", "text", 18), col("Nhà cung cấp", "text", 26), col("Xưởng", "text"), col("Lô sản xuất", "date"), col("Số tiền", "int", 16), col("Ghi chú", "text", 36), col("Người tải lên", "text")],
    rows: rows.map((i) => [i.invoiceDate, PURCHASE_INVOICE_KIND_LABEL[i.kind], i.supplierName, i.factoryName, i.productionDate, i.amount, i.note, i.uploadedBy]),
  };
}
