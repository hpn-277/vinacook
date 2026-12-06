import { describe, expect, it } from "vitest";
import { invoiceLedger, parseInvoiceFilter } from "./purchase-invoice";

const rows = [
  { id: 1, kind: "invoice", factoryId: null, amount: 500_000 },
  { id: 2, kind: "bang_ke_02", factoryId: 3, amount: 1_200_000 },
  { id: 3, kind: "invoice", factoryId: 3, amount: null },
  { id: 4, kind: "invoice", factoryId: 7, amount: 300_000 },
] as const;

const ids = (r: { rows: readonly { id: number }[] }) => r.rows.map((x) => x.id);

describe("invoiceLedger", () => {
  it("totals everything with no filter, unpriced rows counted but not summed", () => {
    const all = invoiceLedger([...rows], { kind: null, factory: null });
    expect(all).toMatchObject({ count: 4, amount: 2_000_000, unpriced: 1 });
    expect(ids(all)).toEqual([1, 2, 3, 4]);
  });

  it("filters by kind", () => {
    expect(invoiceLedger([...rows], { kind: "bang_ke_02", factory: null })).toMatchObject({ count: 1, amount: 1_200_000, unpriced: 0 });
  });

  it("filters by one factory and by no factory", () => {
    const f3 = invoiceLedger([...rows], { kind: null, factory: 3 });
    expect(ids(f3)).toEqual([2, 3]);
    expect(f3).toMatchObject({ amount: 1_200_000, unpriced: 1 });
    expect(ids(invoiceLedger([...rows], { kind: null, factory: "none" }))).toEqual([1]);
  });

  it("combines kind and factory", () => {
    expect(ids(invoiceLedger([...rows], { kind: "invoice", factory: 3 }))).toEqual([3]);
    expect(invoiceLedger([...rows], { kind: "bang_ke_02", factory: "none" })).toMatchObject({ count: 0, amount: 0, unpriced: 0 });
  });
});

describe("parseInvoiceFilter", () => {
  it("reads month, kind and factory", () => {
    expect(parseInvoiceFilter({ month: "2026-11", kind: "bang_ke_02", factory: "4" }, "2026-12-06")).toEqual({ month: "2026-11", kind: "bang_ke_02", factory: 4 });
    expect(parseInvoiceFilter({ factory: "none" }, "2026-12-06").factory).toBe("none");
  });

  it("falls back to this month, any kind, any factory", () => {
    expect(parseInvoiceFilter({}, "2026-12-06")).toEqual({ month: "2026-12", kind: null, factory: null });
    expect(parseInvoiceFilter({ month: "2026-13", kind: "receipt", factory: "0" }, "2026-12-06")).toEqual({ month: "2026-12", kind: null, factory: null });
    expect(parseInvoiceFilter({ month: ["2026-01"], factory: "abc" }, "2026-12-06")).toEqual({ month: "2026-12", kind: null, factory: null });
  });
});
