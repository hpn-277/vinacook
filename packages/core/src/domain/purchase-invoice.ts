import type { Enums } from "../db";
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

type Viewer = { role: string; factory_id: number | null };

/** Staff who see and upload every input invoice. */
export const INVOICE_STAFF_ROLES = ["admin", "manager", "accountant"] as const;

/** See or upload an invoice of `factoryId` (null: not tied to a factory): office staff always, a factory only its own. */
export function invoiceAccess(staff: Viewer, factoryId: number | null): boolean {
  if ((INVOICE_STAFF_ROLES as readonly string[]).includes(staff.role)) return true;
  return staff.role === "factory" && factoryId != null && staff.factory_id === factoryId;
}

export const canDeleteInvoice = (staff: Viewer) => staff.role === "admin";
