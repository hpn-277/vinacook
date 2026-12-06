import { describe, expect, it } from "vitest";
import { evidenceProblem, formatPacks, invoiceOpen, packTotals, runStatus } from "./production-run";
import { canDeleteInvoice, INVOICE_MAX_BYTES, invoiceAccess, invoiceFileProblem } from "./purchase-invoice";
import { canTransition, FACTORY_JOB_STEP, JOB_STATUSES } from "./status";

describe("production run status", () => {
  it("is the least advanced job's", () => {
    expect(runStatus(["shipping", "received", "producing"])).toBe("producing");
    expect(runStatus(["completed", "received"])).toBe("received");
    expect(runStatus(["completed"])).toBe("completed");
  });

  it("completes only from received, and completed is terminal", () => {
    expect(JOB_STATUSES.filter((from) => canTransition("production_jobs", from, "completed"))).toEqual(["received"]);
    for (const to of JOB_STATUSES) expect(canTransition("production_jobs", "completed", to)).toBe(false);
  });

  it("factory steps are accept, then delivered", () => {
    expect(FACTORY_JOB_STEP.sent).toMatchObject({ to: "producing", label: "NHẬN SẢN XUẤT" });
    expect(FACTORY_JOB_STEP.producing).toMatchObject({ to: "shipping", label: "ĐÃ GIAO" });
  });
});

describe("required evidence", () => {
  const none = { deliveryPhoto: false, invoices: 0 };

  it("refuses ĐÃ GIAO without a delivery photo", () => {
    expect(evidenceProblem("shipping", none)).toBe("Cần ảnh giao hàng trước khi báo đã giao");
    expect(evidenceProblem("shipping", { ...none, deliveryPhoto: true })).toBeNull();
  });

  it("refuses completing a run without an invoice; an invoice alone is enough", () => {
    expect(evidenceProblem("completed", { deliveryPhoto: true, invoices: 0 })).toBe("Cần hoá đơn đầu vào hoặc bảng kê 02 để hoàn tất lô sản xuất");
    expect(evidenceProblem("completed", { deliveryPhoto: false, invoices: 1 })).toBeNull();
  });

  it("asks nothing for the other steps (the manager may receive without a photo)", () => {
    for (const to of ["sent", "producing", "received"] as const) expect(evidenceProblem(to, none)).toBeNull();
  });

  it("opens invoices once goods left the factory", () => {
    expect(JOB_STATUSES.filter(invoiceOpen)).toEqual(["shipping", "received", "completed"]);
  });
});

describe("pack totals", () => {
  it("sums every order's packs per product, biggest pack first, with no trace of single orders", () => {
    const totals = packTotals([
      { product_id: 1, pack_name: "Cây 5 kg", kg_per_unit: 5, pack_qty: 2 },
      { product_id: 1, pack_name: "Bao 30 kg", kg_per_unit: 30, pack_qty: 1 },
      { product_id: 1, pack_name: "Cây 5 kg", kg_per_unit: 5, pack_qty: 3 },
      { product_id: 2, pack_name: "Bao 50 kg", kg_per_unit: 50, pack_qty: 0.5 },
      { product_id: 2, pack_name: "Bao 50 kg", kg_per_unit: 50, pack_qty: 0.25 },
    ]);
    expect(totals).toEqual(
      new Map([
        [
          1,
          [
            { pack_name: "Bao 30 kg", kg_per_unit: 30, qty: 1 },
            { pack_name: "Cây 5 kg", kg_per_unit: 5, qty: 5 },
          ],
        ],
        [2, [{ pack_name: "Bao 50 kg", kg_per_unit: 50, qty: 0.75 }]],
      ]),
    );
  });

  it("keeps two packs with the same name but different sizes apart", () => {
    const totals = packTotals([
      { product_id: 1, pack_name: "Thùng", kg_per_unit: 10, pack_qty: 1 },
      { product_id: 1, pack_name: "Thùng", kg_per_unit: 20, pack_qty: 1 },
    ]);
    expect(formatPacks(totals.get(1)!)).toBe("1 × Thùng 20 kg · 1 × Thùng 10 kg");
  });
});

describe("purchase invoices", () => {
  it.each(["image/jpeg", "image/png", "image/webp", "application/pdf"])("accepts %s up to 10MB", (type) => {
    expect(invoiceFileProblem({ type, size: INVOICE_MAX_BYTES })).toBeNull();
  });

  it("rejects other types, empty and oversized files", () => {
    expect(invoiceFileProblem({ type: "text/plain", size: 10 })).toBe("Hoá đơn phải là ảnh (JPEG, PNG, WebP) hoặc PDF");
    expect(invoiceFileProblem({ type: "application/pdf", size: 0 })).toBe("Chọn tệp hoá đơn");
    expect(invoiceFileProblem({ type: "application/pdf", size: INVOICE_MAX_BYTES + 1 })).toBe("Tệp quá lớn (tối đa 10MB)");
  });

  it("office staff reach every invoice; a factory only its own; sales and drivers none", () => {
    for (const role of ["admin", "manager", "accountant"] as const) {
      expect(invoiceAccess({ role, factory_id: null }, 7)).toBe(true);
      expect(invoiceAccess({ role, factory_id: null }, null)).toBe(true);
    }
    expect(invoiceAccess({ role: "factory", factory_id: 7 }, 7)).toBe(true);
    expect(invoiceAccess({ role: "factory", factory_id: 7 }, 8)).toBe(false);
    expect(invoiceAccess({ role: "factory", factory_id: 7 }, null)).toBe(false);
    expect(invoiceAccess({ role: "sale", factory_id: null }, 7)).toBe(false);
    expect(invoiceAccess({ role: "driver", factory_id: null }, 7)).toBe(false);
  });

  it("only the admin deletes", () => {
    expect(canDeleteInvoice({ role: "admin", factory_id: null })).toBe(true);
    for (const role of ["manager", "accountant", "factory", "sale", "driver"] as const) expect(canDeleteInvoice({ role, factory_id: 1 })).toBe(false);
  });
});
