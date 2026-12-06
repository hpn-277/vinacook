import type { Enums } from "../db";
import { can } from "../permissions";
import type { StaffRole } from "../staff";
import { PHOTO_EXTENSION } from "./delivery-photo";

export type PurchaseInvoiceKind = Enums<"purchase_invoice_kind">;

export const PURCHASE_INVOICE_KIND_LABEL: Record<PurchaseInvoiceKind, string> = {
  invoice: "Hoá đơn đầu vào",
  bang_ke_02: "Bảng kê 02",
};
export const PURCHASE_INVOICE_KINDS = Object.keys(PURCHASE_INVOICE_KIND_LABEL) as [PurchaseInvoiceKind, ...PurchaseInvoiceKind[]];

export const INVOICE_MAX_BYTES = 10 * 1024 * 1024;
export const INVOICE_EXTENSION: Record<string, string> = { ...PHOTO_EXTENSION, "application/pdf": "pdf" };

/** Why this upload cannot be an invoice file, or null when it can. */
export function invoiceFileProblem(file: { type: string; size: number }): string | null {
  if (!INVOICE_EXTENSION[file.type]) return "Hoá đơn phải là ảnh (JPEG, PNG, WebP) hoặc PDF";
  if (file.size === 0) return "Chọn tệp hoá đơn";
  if (file.size > INVOICE_MAX_BYTES) return "Tệp quá lớn (tối đa 10MB)";
  return null;
}

type Viewer = { role: StaffRole; factory_id: number | null };

/** See or upload an invoice of `factoryId` (null: not tied to a factory): office staff with production.view always, a factory only its own. */
export function invoiceAccess(staff: Viewer, factoryId: number | null): boolean {
  if (can(staff.role, "production.view")) return true;
  return staff.role === "factory" && factoryId != null && staff.factory_id === factoryId;
}

export const canDeleteInvoice = (staff: Viewer) => can(staff.role, "invoices.delete");

/** null: every factory; "none": invoices not tied to a factory. */
export type InvoiceFactoryFilter = number | "none" | null;
export type InvoiceFilter = { month: string; kind: PurchaseInvoiceKind | null; factory: InvoiceFactoryFilter };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** The list's filters from the URL; anything unreadable falls back to this month, every kind, every factory. */
export function parseInvoiceFilter(params: Record<string, string | string[] | undefined>, today: string): InvoiceFilter {
  const month = one(params.month);
  const kind = one(params.kind);
  const factory = one(params.factory);
  return {
    month: month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : today.slice(0, 7),
    kind: PURCHASE_INVOICE_KINDS.find((k) => k === kind) ?? null,
    factory: factory === "none" ? "none" : factory && /^[1-9]\d*$/.test(factory) ? Number(factory) : null,
  };
}

type LedgerRow = { kind: PurchaseInvoiceKind; factoryId: number | null; amount: number | null };

/** The rows matching kind and factory, with their count and amount; `unpriced` counts rows without an amount, missing from the sum. */
export function invoiceLedger<T extends LedgerRow>(rows: T[], filter: Pick<InvoiceFilter, "kind" | "factory">) {
  const matched = rows.filter(
    (r) =>
      (filter.kind == null || r.kind === filter.kind) &&
      (filter.factory == null || (filter.factory === "none" ? r.factoryId == null : r.factoryId === filter.factory)),
  );
  return {
    rows: matched,
    count: matched.length,
    amount: matched.reduce((s, r) => s + (r.amount ?? 0), 0),
    unpriced: matched.filter((r) => r.amount == null).length,
  };
}
